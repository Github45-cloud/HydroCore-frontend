import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FileBadge,
  FileSpreadsheet,
  FolderKanban,
  GanttChartSquare,
  HardHat,
  LayoutDashboard,
  Receipt,
  Scale,
  Trees,
  Users as UsersIcon,
} from "lucide-react";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import { Logo } from "./pages/AuthLayout";
import { getMe, records, setUnauthorizedHandler, type AuthResponse, type User } from "./api";
import { AppContext, type AppCtx } from "./context";
import type { Project } from "./types";
import Dashboard from "./pages/Dashboard";
import Projects from "./pages/Projects";
import Licenses from "./pages/Licenses";
import Forest from "./pages/Forest";
import Contractors from "./pages/Contractors";
import Bills from "./pages/Bills";
import Progress from "./pages/Progress";
import RunningBillPage from "./pages/RunningBill";
import Documents from "./pages/Documents";
import Notifications from "./components/Notifications";
import ProfileMenu from "./components/ProfileMenu";
import UsersPage from "./pages/Users";

function loadUser(): User | null {
  try {
    const raw = localStorage.getItem("user");
    return raw && localStorage.getItem("token") ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

const NAV = [
  { route: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { route: "projects", label: "Projects", icon: FolderKanban },
  { route: "licenses", label: "Licences & PPA", icon: FileBadge },
  { route: "forest", label: "Forest Documents", icon: Trees },
  { route: "contractors", label: "Contractors", icon: HardHat },
  { route: "bills", label: "Running Bills & Payments", icon: Receipt },
  { route: "runningbill", label: "Running Bill", icon: FileSpreadsheet },
  { route: "progress", label: "Work Progress", icon: GanttChartSquare },
  { route: "documents", label: "Legal & Design Docs", icon: Scale },
  { route: "users", label: "Users", icon: UsersIcon },
] as const;
type Route = (typeof NAV)[number]["route"];

const currentRoute = (): Route => {
  const r = window.location.hash.replace(/^#\/?/, "").split("?")[0];
  return (NAV.find((n) => n.route === r)?.route ?? "dashboard") as Route;
};

export default function App() {
  const [user, setUser] = useState<User | null>(loadUser);
  const [mode, setMode] = useState<"login" | "signup">("login");

  const handleAuth = ({ token, user }: AuthResponse) => {
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(user));
    setUser(user);
  };

  const handleLogout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    setMode("login");
  }, []);

  useEffect(() => setUnauthorizedHandler(handleLogout), [handleLogout]);

  // Refresh the saved user from the server so role changes take effect without signing out.
  const signedIn = !!user;
  useEffect(() => {
    if (!signedIn) return;
    getMe()
      .then((u) => {
        localStorage.setItem("user", JSON.stringify(u));
        setUser(u);
      })
      .catch(() => {});
  }, [signedIn]);

  if (user) return <Shell user={user} onLogout={handleLogout} />;

  return mode === "login" ? (
    <Login onSuccess={handleAuth} onSwitch={() => setMode("signup")} />
  ) : (
    <Signup onSuccess={handleAuth} onSwitch={() => setMode("login")} />
  );
}

function Shell({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [route, setRoute] = useState<Route>(currentRoute);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectIdState] = useState(() => localStorage.getItem("projectId") || "");
  const [loadError, setLoadError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onHash = () => {
      setRoute(currentRoute());
      setMenuOpen(false);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const reloadProjects = useCallback(async () => {
    try {
      setProjects(await records.list("projects"));
      setLoadError("");
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load projects");
    }
  }, []);

  useEffect(() => {
    records
      .list("projects")
      .then(setProjects)
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Failed to load projects"));
  }, []);

  const setProjectId = useCallback((id: string) => {
    localStorage.setItem("projectId", id);
    setProjectIdState(id);
  }, []);

  const project = projects.find((p) => p.id === projectId) ?? projects[0] ?? null;

  const ctx: AppCtx = useMemo(
    () => ({
      user,
      projects,
      project,
      setProjectId,
      reloadProjects,
      navigate: (r: string) => {
        window.location.hash = `#/${r}`;
      },
    }),
    [user, projects, project, setProjectId, reloadProjects],
  );

  const canSeeUsers = user.role === "superadmin" || user.role === "manager";

  const Page = {
    dashboard: Dashboard,
    projects: Projects,
    licenses: Licenses,
    forest: Forest,
    contractors: Contractors,
    bills: Bills,
    runningbill: RunningBillPage,
    progress: Progress,
    documents: Documents,
    users: UsersPage,
  }[route];

  return (
    <AppContext.Provider value={ctx}>
      <div className={`shell ${menuOpen ? "menu-open" : ""}`}>
        <aside className="sidebar">
          <a className="brand" href="#/dashboard">
            <Logo /> HydroCore
          </a>
          <nav>
            {NAV.filter((n) => n.route !== "users" || canSeeUsers).map((n) => (
              <a key={n.route} href={`#/${n.route}`} className={route === n.route ? "active" : ""}>
                <span className="nav-icon" aria-hidden="true">
                  <n.icon size={18} strokeWidth={2} />
                </span>
                {n.label}
              </a>
            ))}
          </nav>
        </aside>
        <div className="main">
          <header className="topbar">
            <button className="icon-btn menu-btn" onClick={() => setMenuOpen((o) => !o)} aria-label="Menu">
              ☰
            </button>
            <label className="project-picker">
              <span className="muted">Project</span>
              <select value={project?.id ?? ""} onChange={(e) => setProjectId(e.target.value)} disabled={!projects.length}>
                {!projects.length && <option value="">No projects yet</option>}
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.capacityMW ? ` (${p.capacityMW} MW)` : ""}
                  </option>
                ))}
              </select>
            </label>
            <a className="btn small ghost" href="#/projects">
              + New project
            </a>
            <div className="topbar-right">
              <Notifications />
              <ProfileMenu user={user} onLogout={onLogout} />
            </div>
          </header>
          {loadError && <p className="form-error page-error">{loadError}</p>}
          <main className="content">
            {/* key remounts the page when the project changes so its data reloads */}
            <Page key={project?.id ?? "none"} />
          </main>
        </div>
      </div>
    </AppContext.Provider>
  );
}