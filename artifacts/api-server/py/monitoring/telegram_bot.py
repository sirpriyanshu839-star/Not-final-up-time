"""
Telegram Bot service for UptimeWatch.
- Runs in background alongside FastAPI
- Handles /start <connect_code> from users
- Sends DOWN/UP alerts to connected chat_ids
- Bot username: @Cortexuptime_bot
"""
from __future__ import annotations

import asyncio
import logging
from typing import Optional

log = logging.getLogger("monitoring.telegram_bot")

_application = None
_bot_initialized = False


async def init_telegram_bot(token: str) -> None:
    global _application, _bot_initialized
    if not token:
        log.warning("Telegram bot disabled: TELEGRAM_BOT_TOKEN missing")
        return

    try:
        from telegram import Update
        from telegram.ext import Application, CommandHandler, ContextTypes

        async def start_command(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
            if not update.message or not update.effective_chat:
                return
            chat_id = update.effective_chat.id
            args = context.args or []

            if not args:
                await update.message.reply_text(
                    "👋 Welcome to UptimeWatch Bot!\n\n"
                    "To connect your account, go to:\n"
                    "Dashboard → Integrations → Telegram → Connect\n\n"
                    "You'll get a personal link to click."
                )
                return

            connect_code = args[0]
            log.info(f"Telegram /start with code={connect_code!r} from chat_id={chat_id}")

            from db import get_pool
            pool = get_pool()

            row = await pool.fetchrow(
                """SELECT id, expires_at, status FROM telegram_integrations
                   WHERE connect_code = $1""",
                connect_code,
            )

            if not row:
                await update.message.reply_text(
                    "❌ Invalid connection code.\n\n"
                    "Please generate a new one from the UptimeWatch dashboard."
                )
                return

            from datetime import datetime, timezone
            now = datetime.now(timezone.utc)
            if row["expires_at"] and row["expires_at"] < now:
                await update.message.reply_text(
                    "⏰ This connection code has expired.\n\n"
                    "Please generate a new one from the UptimeWatch dashboard."
                )
                return

            if row["status"] == "connected":
                await update.message.reply_text("✅ Telegram is already connected to UptimeWatch!")
                return

            await pool.execute(
                """UPDATE telegram_integrations
                   SET chat_id = $1, status = 'connected', connected_at = NOW(), connect_code = NULL
                   WHERE id = $2""",
                chat_id,
                row["id"],
            )

            await update.message.reply_text(
                "✅ Telegram connected to UptimeWatch!\n\n"
                "You'll now receive alerts when your monitors go down or recover.\n\n"
                "📊 Monitor DOWN/UP notifications are now active."
            )
            log.info(f"Telegram integration connected: chat_id={chat_id}")

        app = Application.builder().token(token).build()
        app.add_handler(CommandHandler("start", start_command))

        _application = app
        _bot_initialized = True
        log.info("Telegram bot initialized (@Cortexuptime_bot)")

        # Start polling in background
        asyncio.create_task(_run_polling(app))

    except ImportError:
        log.error("python-telegram-bot not installed. Run: pip install python-telegram-bot")
    except Exception as exc:
        log.error(f"Telegram bot init failed: {exc}")


async def _run_polling(app) -> None:
    try:
        log.info("Telegram bot polling started")
        await app.initialize()
        await app.start()
        await app.updater.start_polling(drop_pending_updates=True)
        log.info("Telegram bot is polling for updates")
        # Keep running until cancelled
        while True:
            await asyncio.sleep(60)
    except asyncio.CancelledError:
        log.info("Telegram polling cancelled")
        await app.updater.stop()
        await app.stop()
        await app.shutdown()
    except Exception as exc:
        log.error(f"Telegram polling error: {exc}")


async def send_monitor_alert(
    chat_id: int,
    monitor_name: str,
    target: str,
    event: str,
    error: Optional[str] = None,
    response_time: Optional[int] = None,
) -> None:
    if not _application or not _bot_initialized:
        return
    try:
        from datetime import datetime
        now = datetime.now().strftime("%I:%M %p")
        if event == "down":
            text = (
                f"🚨 *Monitor DOWN*\n"
                f"Name: {monitor_name}\n"
                f"Target: {target}\n"
                f"Reason: {error or 'Check failed'}\n"
                f"Time: {now}"
            )
        else:
            rt_text = f"{response_time}ms" if response_time else "N/A"
            text = (
                f"✅ *Monitor UP*\n"
                f"Name: {monitor_name}\n"
                f"Target: {target}\n"
                f"Response: {rt_text}\n"
                f"Time: {now}"
            )
        await _application.bot.send_message(
            chat_id=chat_id,
            text=text,
            parse_mode="Markdown",
        )
        log.info(f"Telegram alert sent to chat_id={chat_id}: {monitor_name} {event}")
    except Exception as exc:
        log.error(f"Telegram send error (chat_id={chat_id}): {exc}")
