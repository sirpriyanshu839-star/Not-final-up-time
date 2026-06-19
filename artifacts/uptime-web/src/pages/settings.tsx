import { Layout } from "@/components/layout";
import { useListTeamMembers } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";

export function SettingsPage() {
  const { data: members, isLoading } = useListTeamMembers();
  
  const isMaxMembers = members ? members.length >= 3 : false;

  return (
    <Layout>
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight mb-2">Settings</h1>
        <p className="text-muted-foreground">Manage your team and account preferences.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <Card className="bg-card">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Team Members</CardTitle>
                  <CardDescription>Manage who has access to this workspace.</CardDescription>
                </div>
                <Badge variant="outline" className="font-normal text-xs bg-muted/50">
                  {members?.length || 0} / 3 Seats Used
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {isLoading ? (
                  Array.from({ length: 2 }).map((_, i) => (
                    <div key={i} className="flex items-center justify-between border-b border-border/50 pb-4 last:border-0 last:pb-0">
                      <div className="flex items-center gap-3">
                        <Skeleton className="h-10 w-10 rounded-full" />
                        <div className="space-y-2">
                          <Skeleton className="h-4 w-32" />
                          <Skeleton className="h-3 w-40" />
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  members?.map((member) => (
                    <div key={member.id} className="flex items-center justify-between border-b border-border/50 pb-4 last:border-0 last:pb-0">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-10 w-10 border border-border">
                          <AvatarFallback className="bg-muted text-muted-foreground">
                            {member.name.substring(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="text-sm font-medium leading-none">{member.name}</p>
                          <p className="text-xs text-muted-foreground mt-1">{member.email}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-xs text-muted-foreground hidden md:block">
                          Joined {format(new Date(member.joinedAt), "MMM yyyy")}
                        </div>
                        <Badge variant={member.role === "owner" ? "default" : "secondary"} className={member.role === "owner" ? "bg-primary/20 text-primary hover:bg-primary/20" : ""}>
                          {member.role}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card">
            <CardHeader>
              <CardTitle>Invite Member</CardTitle>
              <CardDescription>Invite a new member to join your workspace.</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="flex gap-4 items-end">
                <div className="space-y-2 flex-1">
                  <Input 
                    type="email" 
                    placeholder="colleague@example.com" 
                    disabled={isMaxMembers}
                    className="bg-background/50"
                  />
                </div>
                <Button 
                  type="button" 
                  disabled={isMaxMembers}
                  className="bg-primary hover:bg-primary/90"
                >
                  Send Invite
                </Button>
              </form>
              {isMaxMembers && (
                <p className="text-xs text-muted-foreground mt-3 flex items-center gap-1">
                  <span className="text-destructive font-medium">Plan limit reached.</span> 
                  You have used all 3 seats on your current plan.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="bg-card border-primary/20 bg-primary/5">
            <CardHeader>
              <CardTitle className="text-primary">Free Plan</CardTitle>
              <CardDescription>You are currently on the free tier.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted-foreground">Monitors</span>
                <span className="font-mono">50</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted-foreground">Interval</span>
                <span className="font-mono">5m</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted-foreground">Members</span>
                <span className="font-mono">3</span>
              </div>
              <Button className="w-full mt-4 bg-primary text-primary-foreground hover:bg-primary/90">Upgrade Plan</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
}
