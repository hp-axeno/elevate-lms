import { LoginForm } from './login-form';
export const metadata = { title: 'Sign in' };
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const samples = process.env.NEXT_PUBLIC_SHOW_SAMPLE_ACCOUNTS === 'true';
  return <LoginForm next={next && next.startsWith('/') && !next.startsWith('//') ? next : '/home'} samples={samples} />;
}
