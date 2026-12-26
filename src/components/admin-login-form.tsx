"use client";

import { useState } from "react";

export function AdminLoginForm() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const res = await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password })
    });

    if (res.ok) {
      const data = await res.json().catch(() => null);
      // Chargement complet : la mise en page de l'admin vérifie la session et n'affiche le menu qu'à ce moment.
      window.location.assign(data?.role === "gym" ? "/gym" : data?.role === "borne" ? "/admin/borne" : "/admin/aujourdhui");
    } else {
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "Mot de passe incorrect");
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="admin-login-form">
      <label className="admin-field">
        <span>Mot de passe</span>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="admin-input"
          autoFocus
          autoComplete="current-password"
        />
      </label>

      {error && <p className="admin-error" role="alert">{error}</p>}

      <button type="submit" disabled={loading} className="admin-btn-primary">
        {loading ? "Connexion..." : "Accéder →"}
      </button>
    </form>
  );
}
