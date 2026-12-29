import React from "react";
import ReactDOM from "react-dom/client";
import { isConfigured } from "@/lib/supabase";
import { AuthProvider } from "@/providers/auth-provider";
import { QueryProvider } from "@/providers/query-client";
import { ThemeProvider } from "@/providers/theme-provider";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider defaultTheme="light">
      {isConfigured ? <QueryProvider><AuthProvider><App /></AuthProvider></QueryProvider> : (
        <main className="mx-auto max-w-lg p-8">
          <h1 className="text-xl font-semibold">Bus Pass is not connected yet</h1>
          <p className="mt-2 text-muted-foreground">Copy <code>.env.example</code> to <code>.env</code> and add your Supabase address and key, or run <code>npm run demo</code> to try the app without an account.</p>
        </main>
      )}
    </ThemeProvider>
  </React.StrictMode>,
);
