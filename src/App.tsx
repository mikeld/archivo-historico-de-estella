import React, { useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useNavigate,
  useLocation,
} from "react-router-dom";
import { onAuthStateChanged, User as FirebaseUser } from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db, loginWithGoogle, logout } from "./lib/firebase";
import { Home } from "./pages/Home";
import { InstallPrompt } from "./components/InstallPrompt";
import { BuildUpdateNotice, CurrentBuildBadge } from "./components/BuildUpdateNotice";

// Code splitting: carga diferida para reducir el paquete inicial de la Home
const HistoricalMap = React.lazy(() => import("./pages/HistoricalMap").then((m) => ({ default: m.HistoricalMap })));
const BeforeAfter = React.lazy(() => import("./pages/BeforeAfter").then((m) => ({ default: m.BeforeAfter })));
const Efemerides = React.lazy(() => import("./pages/Efemerides").then((m) => ({ default: m.Efemerides })));
const NewsArchive = React.lazy(() => import("./pages/NewsArchive").then((m) => ({ default: m.NewsArchive })));
const Documents = React.lazy(() => import("./pages/Documents").then((m) => ({ default: m.Documents })));
const CronistaChat = React.lazy(() => import("./pages/CronistaChat").then((m) => ({ default: m.CronistaChat })));
const Curiosities = React.lazy(() => import("./pages/Curiosities").then((m) => ({ default: m.Curiosities })));
const About = React.lazy(() => import("./pages/About").then((m) => ({ default: m.About })));
const Upload = React.lazy(() => import("./pages/Upload").then((m) => ({ default: m.Upload })));
const Profile = React.lazy(() => import("./pages/Profile").then((m) => ({ default: m.Profile })));
const AdminDashboard = React.lazy(() => import("./pages/AdminDashboard").then((m) => ({ default: m.AdminDashboard })));
const NotFound = React.lazy(() => import("./pages/NotFound").then((m) => ({ default: m.NotFound })));
import {
  Search,
  ImagePlus,
  LogOut,
  LogIn,
  Menu,
  X,
  Landmark,
  ShieldCheck,
  Newspaper,
  UserCircle,
  MessageCircleQuestion,
  Info,
  Sparkles,
  History,
  MapPin,
  ArrowLeftRight,
  ScrollText,
  ChevronDown,
  Compass,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "./lib/utils";
import { Role } from "./types";

export function Navigation({
  user,
  onLogout,
  userRole,
}: {
  user: FirebaseUser | null;
  onLogout: () => void;
  userRole: Role;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreRef = React.useRef<HTMLDivElement>(null);
  const location = useLocation();
  const isAdmin =
    user?.email === "mikeldiaz0@gmail.com" ||
    user?.email === "estellaescapecity@gmail.com" ||
    userRole === "admin";

  const primaryLinks = [
    { to: "/", label: "Fotografías", icon: Search },
    { to: "/mapa", label: "Mapa", icon: MapPin },
    { to: "/documentos", label: "Documentos", icon: ScrollText },
    { to: "/news", label: "Hemeroteca", icon: Newspaper },
  ];

  const moreLinks = [
    { to: "/antes-despues", label: "Antes y Después", desc: "Comparativas del siglo XX", icon: ArrowLeftRight },
    { to: "/efemerides", label: "Efemérides", desc: "Tal día como hoy en la historia", icon: History },
    { to: "/curiosities", label: "Curiosidades", desc: "Historias y anécdotas", icon: MessageCircleQuestion },
    { to: "/cronista", label: "El Cronista IA", desc: "Consulta histórica inteligente", icon: Sparkles },
    { to: "/about", label: "Sobre el proyecto", desc: "Fuentes y cómo colaborar", icon: Info },
  ];

  const isRouteActive = (to: string) =>
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  const isMoreActive = moreLinks.some((l) => isRouteActive(l.to)) || (isAdmin && isRouteActive("/admin"));

  // Close menus on route change
  useEffect(() => {
    setIsOpen(false);
    setIsMoreOpen(false);
  }, [location.pathname]);

  // Close "Explorar" dropdown on outside click or Escape
  useEffect(() => {
    if (!isMoreOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setIsMoreOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsMoreOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [isMoreOpen]);

  return (
    <header className="bg-[#faf9f5]/92 backdrop-blur-md border-b border-[#e5e3dc] sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Brand */}
          <Link to="/" className="flex items-center gap-2 shrink-0 group">
            <div className="bg-[#3f3f2c] p-1.5 xl:p-2 rounded-xl shadow-xs group-hover:bg-[#5A5A40] transition-colors">
              <Landmark className="w-4.5 h-4.5 xl:w-5 xl:h-5 text-[#f5f3ea]" aria-hidden="true" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-serif font-bold text-base xl:text-lg text-[#2a2a1d] tracking-tight whitespace-nowrap">
                Archivo Histórico
              </span>
              <span className="text-[9px] xl:text-[10px] uppercase tracking-[0.16em] text-[#5A5A40] font-semibold mt-0.5 whitespace-nowrap">
                Navarra · Nafarroa
              </span>
            </div>
          </Link>

          {/* Desktop primary nav (fits comfortably from 1024px upward) */}
          <nav aria-label="Navegación principal" className="hidden lg:flex items-center gap-0.5 xl:gap-1">
            {primaryLinks.map((link) => {
              const active = isRouteActive(link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "px-2.5 xl:px-3 py-1.5 rounded-full text-[13px] xl:text-sm font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border",
                    active
                      ? "bg-[#3f3f2c] text-[#faf9f5] border-[#3f3f2c] shadow-xs"
                      : "text-[#474736] border-transparent hover:bg-[#eae8df] hover:text-[#2a2a1d]"
                  )}
                >
                  <link.icon className="hidden xl:block w-3.5 h-3.5 shrink-0 opacity-85" aria-hidden="true" />
                  <span>{link.label}</span>
                </Link>
              );
            })}

            {/* Explorar dropdown */}
            <div className="relative shrink-0" ref={moreRef}>
              <button
                type="button"
                aria-expanded={isMoreOpen}
                aria-controls="nav-more-menu"
                onClick={() => setIsMoreOpen((v) => !v)}
                className={cn(
                  "px-2.5 xl:px-3 py-1.5 rounded-full text-[13px] xl:text-sm font-medium flex items-center gap-1 transition-colors whitespace-nowrap border cursor-pointer",
                  isMoreActive || isMoreOpen
                    ? "bg-[#eae8df] text-[#2a2a1d] border-[#cfccc0]"
                    : "text-[#474736] border-transparent hover:bg-[#eae8df] hover:text-[#2a2a1d]"
                )}
              >
                <Compass className="hidden xl:block w-3.5 h-3.5 shrink-0 opacity-85" aria-hidden="true" />
                <span>Explorar</span>
                <ChevronDown
                  className={cn("w-3.5 h-3.5 shrink-0 transition-transform duration-150", isMoreOpen && "rotate-180")}
                  aria-hidden="true"
                />
              </button>

              {isMoreOpen && (
                <div
                  id="nav-more-menu"
                  className="absolute right-0 top-full mt-2 w-72 bg-white border border-[#e5e3dc] rounded-2xl shadow-xl p-2 z-50"
                >
                  <div className="space-y-0.5">
                    {moreLinks.map((item) => {
                      const active = isRouteActive(item.to);
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex items-start gap-3 px-3 py-2.5 rounded-xl transition-colors",
                            active
                              ? "bg-[#f0eee6] text-[#2a2a1d]"
                              : "text-gray-700 hover:bg-[#f6f5f0]"
                          )}
                        >
                          <div className={cn("mt-0.5 p-1.5 rounded-lg shrink-0", active ? "bg-[#3f3f2c] text-amber-200" : "bg-[#f2f0e8] text-[#5A5A40]")}>
                            <item.icon className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold leading-tight flex items-center gap-1.5">
                              <span>{item.label}</span>
                              {active && <span className="w-1.5 h-1.5 rounded-full bg-[#3f3f2c]" aria-hidden="true" />}
                            </div>
                            <div className="text-xs text-gray-500 mt-0.5">{item.desc}</div>
                          </div>
                        </Link>
                      );
                    })}
                    {isAdmin && (
                      <Link
                        to="/admin"
                        aria-current={isRouteActive("/admin") ? "page" : undefined}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-indigo-700 hover:bg-indigo-50 transition-colors mt-1 border-t border-gray-100"
                      >
                        <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600 shrink-0">
                          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <span className="text-sm font-semibold">Administración</span>
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* Right actions (desktop) */}
          <div className="hidden lg:flex items-center gap-1.5 xl:gap-2 shrink-0">
            <Link
              to="/upload"
              className="bg-[#5A5A40] hover:bg-[#3f3f2c] text-[#faf9f5] px-3 xl:px-3.5 py-1.5 rounded-full text-[13px] xl:text-sm font-semibold flex items-center gap-1.5 transition-colors shadow-xs active:scale-95 whitespace-nowrap shrink-0"
            >
              <ImagePlus className="w-3.5 h-3.5 xl:w-4 xl:h-4 shrink-0" aria-hidden="true" />
              <span>Subir foto</span>
            </Link>

            {user ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <Link to="/profile" className="relative" title="Mi Perfil" aria-label="Mi Perfil">
                  <img
                    src={user.photoURL || `https://ui-avatars.com/api/?name=${user.email}`}
                    alt="Avatar"
                    className="w-8 h-8 rounded-full border-2 border-[#e5e3dc] hover:border-[#5A5A40] transition-colors"
                  />
                </Link>
                <button
                  type="button"
                  onClick={onLogout}
                  className="text-gray-400 hover:text-red-600 transition-colors p-1.5 rounded-full hover:bg-red-50 cursor-pointer"
                  title="Cerrar sesión"
                  aria-label="Cerrar sesión"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={loginWithGoogle}
                className="text-[#7c2329] hover:bg-red-50 font-semibold px-3 xl:px-3.5 py-1.5 rounded-full text-[13px] xl:text-sm flex items-center gap-1.5 transition-colors border border-red-200/80 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 xl:w-4 xl:h-4 shrink-0" aria-hidden="true" />
                <span>Acceder</span>
              </button>
            )}
          </div>

          {/* Mobile & Tablet menu button (< 1024px) */}
          <div className="flex items-center gap-2 lg:hidden">
            <Link
              to="/upload"
              className="bg-[#5A5A40] text-[#faf9f5] p-2 rounded-full sm:px-3 sm:py-1.5 text-xs font-semibold flex items-center gap-1"
              aria-label="Subir foto"
            >
              <ImagePlus className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Subir foto</span>
            </Link>
            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              aria-expanded={isOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={isOpen ? "Cerrar menú" : "Abrir menú"}
              className="inline-flex items-center justify-center p-2 rounded-xl text-[#3f3f2c] hover:bg-[#eae8df] transition-colors cursor-pointer"
            >
              {isOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu drawer */}
      <AnimatePresence>
        {isOpen && (
          <motion.nav
            id="mobile-nav-drawer"
            aria-label="Navegación móvil"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: [0.04, 0.62, 0.23, 0.98] }}
            className="lg:hidden border-t border-[#e5e3dc] bg-[#faf9f5] overflow-hidden shadow-xl"
          >
            <div className="pt-3 pb-5 px-4 space-y-4 max-h-[calc(100dvh-4rem)] overflow-y-auto">
              <div>
                <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#5A5A40]/70">
                  Archivo
                </p>
                <div className="space-y-0.5">
                  {primaryLinks.map((link) => {
                    const active = isRouteActive(link.to);
                    return (
                      <Link
                        key={link.to}
                        to={link.to}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors",
                          active ? "bg-[#3f3f2c] text-[#faf9f5]" : "text-gray-800 hover:bg-[#eae8df]"
                        )}
                      >
                        <link.icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{link.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#5A5A40]/70">
                  Explorar
                </p>
                <div className="space-y-0.5">
                  {moreLinks.map((link) => {
                    const active = isRouteActive(link.to);
                    return (
                      <Link
                        key={link.to}
                        to={link.to}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors",
                          active ? "bg-[#eae8df] text-[#2a2a1d] font-semibold" : "text-gray-700 hover:bg-[#eae8df]/70"
                        )}
                      >
                        <link.icon className="w-4 h-4 shrink-0 opacity-75" aria-hidden="true" />
                        <span>{link.label}</span>
                      </Link>
                    );
                  })}
                  {isAdmin && (
                    <Link
                      to="/admin"
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-indigo-700 hover:bg-indigo-50 transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Administración</span>
                    </Link>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[#e5e3dc]">
                {user ? (
                  <div className="flex items-center gap-3 px-2">
                    <Link to="/profile" className="flex items-center gap-3 flex-1 min-w-0">
                      <img
                        className="h-10 w-10 rounded-full border-2 border-[#5A5A40]"
                        src={user.photoURL || `https://ui-avatars.com/api/?name=${user.email}`}
                        alt=""
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-gray-900 truncate">
                          {user.displayName || user.email}
                        </div>
                        <div className="text-xs text-[#5A5A40] font-medium">Ver mi perfil →</div>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        onLogout();
                      }}
                      className="bg-red-50 p-2.5 rounded-xl text-red-600 hover:bg-red-100 transition-colors"
                      aria-label="Cerrar sesión"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      loginWithGoogle();
                    }}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold text-[#7c2329] bg-red-50 border border-red-200/80 hover:bg-red-100 transition-colors"
                  >
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    <span>Acceder con Google</span>
                  </button>
                )}
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

function FloatingCronistaButton() {
  const location = useLocation();
  if (location.pathname.startsWith("/cronista")) return null;
  return (
    <Link
      to="/cronista"
      className="fixed bottom-5 right-5 z-40 bg-[#3f3f2c] hover:bg-[#5A5A40] text-white pl-3.5 pr-4 py-2.5 rounded-full shadow-lg hover:shadow-xl transition-all flex items-center gap-2 group active:scale-95 border border-[#6b6b4d]/60"
      title="Preguntar al Cronista IA"
    >
      <Sparkles className="w-4 h-4 text-amber-300 group-hover:rotate-12 transition-transform" aria-hidden="true" />
      <span className="text-xs sm:text-sm font-semibold tracking-wide">Cronista IA</span>
    </Link>
  );
}

function SpaRedirectHandler() {
  const navigate = useNavigate();
  useEffect(() => {
    const redirect = sessionStorage.getItem("spa_redirect_path");
    if (redirect) {
      sessionStorage.removeItem("spa_redirect_path");
      navigate(redirect, { replace: true });
    }
  }, [navigate]);
  return null;
}

export function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [userRole, setUserRole] = useState<Role>("user");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        try {
          const snap = await getDoc(doc(db, "users", u.uid));
          if (snap.exists()) {
            const data = snap.data();
            if (data.role) setUserRole(data.role);
            else if (data.isAdmin) setUserRole("admin");
            else setUserRole("user");
          }
        } catch (e) {
          console.error("Error fetching user role", e);
          setUserRole("user");
        }
      } else {
        setUserRole("user");
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  if (loading) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-amber-600"></div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <SpaRedirectHandler />
      <div className="min-h-screen bg-[#f5f5f0] flex flex-col font-sans">
        <Navigation user={user} onLogout={logout} userRole={userRole} />
        <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
          <React.Suspense
            fallback={
              <div className="min-h-[50vh] w-full flex items-center justify-center">
                <div className="flex flex-col items-center gap-3">
                  <div className="animate-spin rounded-full h-8 w-8 border-2 border-[#5A5A40] border-t-transparent" />
                  <span className="text-xs text-gray-500 font-medium tracking-wide">Cargando archivo...</span>
                </div>
              </div>
            }
          >
            <Routes>
              <Route path="/" element={<Home user={user} userRole={userRole} />} />
              <Route path="/mapa" element={<HistoricalMap user={user} userRole={userRole} />} />
              <Route path="/antes-despues" element={<BeforeAfter />} />
              <Route path="/efemerides" element={<Efemerides user={user} />} />
              <Route path="/news" element={<NewsArchive user={user} />} />
              <Route path="/documentos" element={<Documents />} />
              <Route path="/cronista" element={<CronistaChat user={user} />} />
              <Route path="/curiosities" element={<Curiosities user={user} />} />
              <Route path="/about" element={<About />} />
              <Route path="/upload" element={<Upload user={user} userRole={userRole} />} />
              <Route path="/profile" element={<Profile user={user} userRole={userRole} />} />
              <Route
                path="/admin"
                element={<AdminDashboard user={user} userRole={userRole} />}
              />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </React.Suspense>
        </main>

        {/* Floating "Preguntar al Cronista" AI button (hidden inside /cronista) */}
        <FloatingCronistaButton />

        {/* PWA Mobile Install Prompt */}
        <InstallPrompt />

        {/* Notificación sutil de nueva compilación / versión web */}
        <BuildUpdateNotice />

        <footer className="bg-white border-t border-[#e8e8e6] pt-12 pb-20 mt-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-12 mb-10">
              {/* Col 1 */}
              <div className="space-y-4 text-center md:text-left">
                <h3 className="font-serif text-xl text-[#3A3A28] font-bold">
                  Archivo Histórico de Navarra
                </h3>
                <p className="text-sm text-gray-500 max-w-sm mx-auto md:mx-0">
                  Memoria gráfica y hemeroteca colectiva para preservar y descubrir las historias que esconden las calles, pueblos y fotografías de Navarra.
                </p>
              </div>

              {/* Col 2 */}
              <div className="space-y-4 text-center">
                <h4 className="font-medium text-gray-900 uppercase tracking-widest text-xs">Aviso Legal y Enlaces</h4>
                <ul className="space-y-2 text-sm text-gray-500">
                  <li><Link to="/about" className="hover:text-teal-600 transition-colors">Sobre el proyecto</Link></li>
                  <li><a href="#" className="hover:text-teal-600 transition-colors">Política de Privacidad</a></li>
                  <li><a href="#" className="hover:text-teal-600 transition-colors">Términos de Uso</a></li>
                </ul>
              </div>

              {/* Col 3 - Sponsors / Created by */}
              <div className="space-y-4 text-center md:text-right flex flex-col items-center md:items-end">
                <h4 className="font-medium text-gray-900 uppercase tracking-widest text-xs">Un proyecto desarrollado por</h4>
                <a 
                  href="https://estellaescapecity.com" 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="group block relative"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-red-500/10 to-orange-500/10 rounded-2xl blur-xl group-hover:blur-2xl transition-all opacity-0 group-hover:opacity-100"></div>
                  <div className="relative bg-white border border-[#e8e8e6] p-4 rounded-2xl shadow-sm group-hover:shadow-md transition-all flex flex-col items-center gap-3 w-56">
                     <img 
                       src="/logo.png" 
                       alt="Logo Estella Escape City" 
                       className="h-24 w-auto object-contain"
                       onError={(e) => {
                         e.currentTarget.style.display = 'none';
                         e.currentTarget.nextElementSibling?.classList.remove('hidden');
                       }}
                     />
                     <div className="hidden font-serif font-bold text-[#8c1c24] text-center leading-tight">
                       Estella-Lizarra<br/>
                       <span className="text-xs uppercase tracking-widest text-gray-500">Escape City</span>
                     </div>
                     <span className="text-xs text-gray-500 font-medium group-hover:text-[#8c1c24] transition-colors">Visitar web oficial &rarr;</span>
                  </div>
                </a>
              </div>
            </div>
            
            <div className="border-t border-[#e8e8e6] pt-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-400">
              <p>&copy; {new Date().getFullYear()} Archivo Histórico de Navarra · Memoria Gráfica Colectiva.</p>
              <CurrentBuildBadge />
            </div>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  );
}

export default App;
