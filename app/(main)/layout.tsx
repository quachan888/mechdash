import Sidebar from '@/components/sidebar';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Sidebar />
      <main className="min-w-0 flex-1 overflow-auto bg-[#eef1f5] pt-14 md:pt-0">
        {children}
      </main>
    </>
  );
}
