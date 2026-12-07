const API_URL = "http://localhost:5000/api/auth";

export type User = { id: number; name: string; email: string };
export type AuthResponse = { token: string; user: User };

async function request(path: string, body: object): Promise<AuthResponse> {
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || "Something went wrong");
  }
  return data;
}

export const signup = (name: string, email: string, password: string) =>
  request("/signup", { name, email, password });

export const login = (email: string, password: string) =>
  request("/login", { email, password });