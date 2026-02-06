import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { 
  LayoutDashboard, Users, FileText, Settings, LogOut, 
  CheckSquare, UserCircle, MessageSquare, Menu, X, AlertTriangle
} from 'lucide-react';
import { useState } from 'react';
import { useLayout } from '@/contexts/LayoutContext';

const DISCLAIMER = "IMPORTANT NOTICE: The information shared through this application is for organizational and coordination purposes only. No income or earnings are guaranteed. Individual results vary based on effort, market conditions, and other factors.";

export default function Layout() {
  const { profile, signOut, isAdmin, isOnHold } = useAuth();
  const { layoutWidth } = useLayout();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const navItems = [
    { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/tasks', icon: CheckSquare, label: 'Tasks' },
    { to: '/customers', icon: UserCircle, label: 'Customers' },
    { to: '/team', icon: Users, label: 'Team' },
    { to: '/messages', icon: MessageSquare, label: 'Messages' },
    { to: '/content', icon: FileText, label: 'Content' },
    ...(isAdmin ? [
      { to: '/admin/users', icon: Users, label: 'Users' },
    ] : []),
  ];

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      {/* Navigation */}
      <nav className="sticky top-0 z-50 h-16 bg-white/90 backdrop-blur border-b border-neutral-100">
        <div className="mx-auto px-4 h-full flex items-center justify-between transition-all" style={{ maxWidth: layoutWidth === 100 ? '100%' : `${layoutWidth * 14}px` }}>
          <div className="flex items-center gap-8">
            <span className="text-xl font-bold text-neutral-900">Leader Hub</span>
            <div className="hidden md:flex items-center gap-1">
              {navItems.map(({ to, icon: Icon, label }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'text-primary-600 bg-primary-50'
                        : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50'
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </NavLink>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Settings Icon - Icon Only with Tooltip */}
            <NavLink
              to="/settings"
              className={({ isActive }) =>
                `relative group p-2.5 rounded-lg transition-colors ${
                  isActive
                    ? 'text-primary-600 bg-primary-50'
                    : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50'
                }`
              }
              title="Settings"
            >
              <Settings className="w-5 h-5" />
              <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-neutral-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                Settings
              </span>
            </NavLink>

            <div className="hidden sm:flex items-center gap-2 ml-2 pl-2 border-l border-neutral-200">
              <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 text-sm font-medium">
                {profile?.name?.charAt(0) || 'U'}
              </div>
              <span className="text-sm text-neutral-700">{profile?.name}</span>
            </div>
            <button
              onClick={handleSignOut}
              className="hidden sm:flex items-center gap-2 px-3 py-2 text-sm text-neutral-500 hover:text-neutral-900 rounded-lg hover:bg-neutral-50"
            >
              <LogOut className="w-4 h-4" />
            </button>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 text-neutral-500"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="md:hidden absolute top-16 left-0 right-0 bg-white border-b border-neutral-100 shadow-lg">
            <div className="p-4 space-y-1">
              {navItems.map(({ to, icon: Icon, label }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium ${
                      isActive
                        ? 'text-primary-600 bg-primary-50'
                        : 'text-neutral-600 hover:bg-neutral-50'
                    }`
                  }
                >
                  <Icon className="w-5 h-5" />
                  {label}
                </NavLink>
              ))}
              <NavLink
                to="/settings"
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium ${
                    isActive
                      ? 'text-primary-600 bg-primary-50'
                      : 'text-neutral-600 hover:bg-neutral-50'
                  }`
                }
              >
                <Settings className="w-5 h-5" />
                Settings
              </NavLink>
              <button
                onClick={handleSignOut}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-neutral-600 hover:bg-neutral-50"
              >
                <LogOut className="w-5 h-5" />
                Sign Out
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* Main content */}
      <main className="flex-1">
        <div className="mx-auto px-4 py-8 transition-all" style={{ maxWidth: layoutWidth === 100 ? '100%' : `${layoutWidth * 14}px` }}>
          {isOnHold && !isAdmin && (
            <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-amber-800">Payment Required</p>
                <p className="text-sm text-amber-700 mt-1">Your account is currently on hold due to pending payment. Some features may be restricted. Please contact your administrator or update your payment method to restore full access.</p>
              </div>
            </div>
          )}
          <Outlet />
        </div>
      </main>

      {/* Legal Disclaimer Footer */}
      <footer className="bg-neutral-100 border-t border-neutral-200">
        <div className="mx-auto px-4 py-4 transition-all" style={{ maxWidth: layoutWidth === 100 ? '100%' : `${layoutWidth * 14}px` }}>
          <p className="text-xs text-neutral-500 text-center">
            {DISCLAIMER} &copy; {new Date().getFullYear()} MaxilinReview. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
