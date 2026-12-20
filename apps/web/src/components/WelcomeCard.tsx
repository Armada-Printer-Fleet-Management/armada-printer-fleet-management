import { Card, CardHeader, CardTitle } from '@armada/ui-kit';

import { useCurrentUser } from '../lib/current-user';

export function WelcomeCard() {
  const { account } = useCurrentUser();
  let greeting = 'Welcome back';
  if (account.kind === 'signed-out') greeting = 'Welcome';
  if (account.kind === 'ready' && account.account.firstName) {
    greeting = `Welcome back, ${account.account.firstName}`;
  }
  return (
    <Card className="overflow-hidden border-border">
      <CardHeader className="bg-primary text-primary-foreground">
        <CardTitle>{greeting}</CardTitle>
      </CardHeader>
    </Card>
  );
}
