import './globals.css';

export const metadata = { title: 'Trend Radar', description: 'Turn social conversations into content ideas' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
