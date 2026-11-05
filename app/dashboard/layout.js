import Sidebar from '@/components/Sidebar'

export default function DashboardLayout({ children }) {
  return (
    <div className="flex min-h-screen bg-surface">
      <Sidebar />
      <div className="flex-1 overflow-y-auto">
        {/* The current page (e.g., your Studio component) renders here */}
        {children}
      </div>
    </div>
  )
}