import { requirePerm } from '@/lib/session';
import { WizardShell } from '@/components/path-wizard/wizard-shell';

export const metadata = { title: 'Create learning path' };
/** Front-end prototype: the wizard keeps everything in the browser, nothing is saved. */
export default async function NewPathWizard() {
  await requirePerm('content.create');
  return <WizardShell />;
}
