import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { Globe, Key, Target, Server, Activity, Clock } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { motion } from "framer-motion";

export function LandingPage() {
  const features = [
    { title: "Website Monitoring", desc: "Be the first to know that your website is down!", icon: Globe },
    { title: "Keyword Monitoring", desc: "Check if specific keyword exists or missing.", icon: Key },
    { title: "Ping Monitoring", desc: "Ping your server to check its availability.", icon: Target },
    { title: "Port Monitoring", desc: "Monitor any specific port (e.g. SMTP, DNS, custom).", icon: Server },
    { title: "Cron Job Monitoring", desc: "Monitor cron jobs and background tasks.", icon: Clock },
    { title: "API Monitoring", desc: "Monitor API endpoints and their responses.", icon: Activity },
  ];

  return (
    <Layout>
      <div className="flex flex-col items-center text-center py-20 lg:py-32">
        <motion.h1 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-4xl md:text-6xl font-bold tracking-tight text-foreground max-w-3xl"
        >
          Meet the <span className="text-primary">#1</span> uptime monitoring service
        </motion.h1>
        <motion.p 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mt-6 text-xl text-muted-foreground max-w-2xl"
        >
          Get 50 monitors with 5-minute checks totally FREE. 
          Be the first to know when your site goes down.
        </motion.p>
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mt-10"
        >
          <Button asChild size="lg" className="h-12 px-8 text-lg bg-primary hover:bg-primary/90 text-primary-foreground font-semibold">
            <Link href="/monitors">Start Monitoring Now</Link>
          </Button>
        </motion.div>
      </div>

      <div className="py-16">
        <h2 className="text-3xl font-bold text-center mb-12">What we monitor</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((f, i) => (
            <motion.div 
              key={i}
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.05 }}
              className="bg-card border border-border p-6 rounded-xl text-left"
            >
              <f.icon className="h-10 w-10 text-primary mb-4" />
              <h3 className="text-xl font-semibold mb-2">{f.title}</h3>
              <p className="text-muted-foreground">{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>

      <div className="py-16 max-w-3xl mx-auto">
        <h2 className="text-3xl font-bold text-center mb-12">Frequently Asked Questions</h2>
        <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="item-1">
            <AccordionTrigger className="text-lg">What is an uptime monitor?</AccordionTrigger>
            <AccordionContent className="text-muted-foreground text-base">
              It is a service that checks your website at regular intervals and notifies you if it's down.
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="item-2">
            <AccordionTrigger className="text-lg">Is it really free?</AccordionTrigger>
            <AccordionContent className="text-muted-foreground text-base">
              Yes, our basic plan includes 50 monitors with 5-minute intervals for free.
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </Layout>
  );
}
