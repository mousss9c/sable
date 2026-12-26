import { ActivitySection } from './Activity';
import { LimitsSection } from './Limits';
import { OtherProvidersUsage } from './OtherProviders';
import './usage.css';

/** Settings > Usage: plan limits per account, then where the tokens went. */
export function Usage() {
  return (
    <div className="set-stack usage-page">
      <LimitsSection />
      <OtherProvidersUsage />
      <ActivitySection />
    </div>
  );
}
