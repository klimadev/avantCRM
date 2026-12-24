import { useParams } from 'react-router-dom';
import { OnboardingFlow } from '../components/platform/OnboardingFlow';

export function JoinPage() {
  const { token } = useParams<{ token: string }>();
  return <OnboardingFlow token={token} mode="team" />;
}
