'use client';

import dynamic from 'next/dynamic';

const App = dynamic(() => import('../App'), {
  ssr: false,
  loading: () => (
    <div className="min-h-screen bg-[#F4ECD8] flex items-center justify-center font-serif text-[#2C221E]">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-[#9A3412] border-t-transparent rounded-full animate-spin" />
        <span className="text-sm font-semibold tracking-wide">Opening Vigilant Memory...</span>
      </div>
    </div>
  ),
});

export default function Page() {
  return <App />;
}
