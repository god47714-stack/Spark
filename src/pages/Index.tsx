import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const Index = () => {
  const [stats, setStats] = useState({ sites: 0, users: 0 });

  useEffect(() => {
    const fetchStats = async () => {
      const { count: siteCount } = await supabase
        .from("websites")
        .select("*", { count: "exact", head: true })
        .eq("is_published", true);

      setStats({ sites: siteCount || 0, users: siteCount || 0 });
    };
    fetchStats();
  }, []);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Hero */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-20">
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/50 px-4 py-1.5 text-sm text-muted-foreground mb-8">
          🤖 Powered by Telegram Bot
        </div>

        <h1 className="text-4xl md:text-6xl font-black text-foreground text-center max-w-3xl leading-tight tracking-tight">
          Build Websites
          <br />
          <span className="bg-gradient-to-r from-primary to-accent-foreground bg-clip-text text-transparent">
            From Telegram
          </span>
        </h1>

        <p className="mt-6 text-lg text-muted-foreground text-center max-w-xl">
          Create & host your website using our Telegram bot. Choose AI mode for instant generation or manual mode to code it yourself.
        </p>

        <div className="mt-8 flex gap-4">
          <a
            href="https://t.me/xonyxhq"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-primary-foreground font-semibold hover:opacity-90 transition"
          >
            🚀 Open Bot
          </a>
        </div>

        {/* Stats */}
        <div className="mt-16 flex gap-12 text-center">
          <div>
            <div className="text-3xl font-bold text-foreground">{stats.sites}</div>
            <div className="text-sm text-muted-foreground">Sites Created</div>
          </div>
          <div>
            <div className="text-3xl font-bold text-foreground">2</div>
            <div className="text-sm text-muted-foreground">Build Modes</div>
          </div>
          <div>
            <div className="text-3xl font-bold text-foreground">∞</div>
            <div className="text-sm text-muted-foreground">Possibilities</div>
          </div>
        </div>
      </div>

      {/* Features */}
      <div className="border-t border-border bg-muted/30 px-4 py-16">
        <div className="max-w-4xl mx-auto grid md:grid-cols-3 gap-8">
          <div className="rounded-xl border border-border bg-card p-6">
            <div className="text-2xl mb-3">🤖</div>
            <h3 className="font-bold text-foreground mb-2">AI Mode</h3>
            <p className="text-sm text-muted-foreground">
              Describe your website and let AI generate beautiful code instantly.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-6">
            <div className="text-2xl mb-3">💻</div>
            <h3 className="font-bold text-foreground mb-2">Manual Mode</h3>
            <p className="text-sm text-muted-foreground">
              Write HTML, CSS & JS directly. Full control over your website.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-6">
            <div className="text-2xl mb-3">🔍</div>
            <h3 className="font-bold text-foreground mb-2">AI Code Checker</h3>
            <p className="text-sm text-muted-foreground">
              Get instant code reviews with error detection and improvement tips.
            </p>
          </div>
        </div>
      </div>

      <footer className="border-t border-border px-4 py-6 text-center text-sm text-muted-foreground">
        Built with Telegram Bot + AI
      </footer>
    </div>
  );
};

export default Index;
