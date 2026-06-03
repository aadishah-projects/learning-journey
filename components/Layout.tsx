"use client";

import Sidebar from "./Sidebar";
import Toast from "./Toast";

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#0D0D0D] text-[#F0F0F0]">
      <Sidebar />
      <div className="app-main">
        <main className="app-content flex-1 px-4 pb-28 pt-20 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">
          {children}
        </main>
      </div>
      <Toast />
    </div>
  );
}
