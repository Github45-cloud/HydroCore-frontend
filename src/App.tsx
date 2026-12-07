import { useState } from "react";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import type { AuthResponse, User } from "./api";

function loadUser(): User | null {
  try {
    const raw = localStorage.getItem("user");
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(loadUser);
  const [mode, setMode] = useState<"login" | "signup">("login");

  const handleAuth = ({ token, user }: AuthResponse) => {
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(user));
    setUser(user);
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    setMode("login");
  };

  if (user) {
    return (
      <div className="auth-card">
        <h1>Welcome, {user.name}</h1>
        <p>You are logged in as {user.email}</p>
        <button onClick={handleLogout}>Log out</button>
      </div>
    );
  }

  return mode === "login" ? (
    <Login onSuccess={handleAuth} onSwitch={() => setMode("signup")} />
  ) : (
    <Signup onSuccess={handleAuth} onSwitch={() => setMode("login")} />
  );
}