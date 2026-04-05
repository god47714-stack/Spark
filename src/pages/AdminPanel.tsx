import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

const ADMIN_PASSWORD = "347";

const AdminPanel = () => {
  const [authed, setAuthed] = useState(false);
  const [password, setPassword] = useState("");
  const [tab, setTab] = useState<"channels" | "broadcast" | "stats">("channels");

  // Force join channels
  const [channels, setChannels] = useState<any[]>([]);
  const [newChannel, setNewChannel] = useState({ channel_id: "", channel_invite_link: "", button_name: "Join Channel" });
  
  // Broadcast
  const [broadcastMsg, setBroadcastMsg] = useState("");
  const [broadcastStatus, setBroadcastStatus] = useState("");

  // Stats
  const [stats, setStats] = useState({ users: 0, sites: 0, bots: 0 });

  useEffect(() => {
    if (authed) {
      fetchChannels();
      fetchStats();
    }
  }, [authed]);

  const fetchChannels = async () => {
    const { data } = await supabase.from("force_join_channels").select("*").order("created_at", { ascending: false });
    setChannels(data || []);
  };

  const fetchStats = async () => {
    const { count: users } = await supabase.from("bot_users" as any).select("*", { count: "exact", head: true });
    const { count: sites } = await supabase.from("websites").select("*", { count: "exact", head: true });
    const { count: bots } = await supabase.from("bot_projects" as any).select("*", { count: "exact", head: true });
    setStats({ users: users || 0, sites: sites || 0, bots: bots || 0 });
  };

  const addChannel = async () => {
    if (!newChannel.channel_id || !newChannel.channel_invite_link) return;
    await supabase.from("force_join_channels").insert(newChannel as any);
    setNewChannel({ channel_id: "", channel_invite_link: "", button_name: "Join Channel" });
    fetchChannels();
  };

  const toggleChannel = async (id: string, isActive: boolean) => {
    await supabase.from("force_join_channels").update({ is_active: !isActive } as any).eq("id", id);
    fetchChannels();
  };

  const deleteChannel = async (id: string) => {
    await supabase.from("force_join_channels").delete().eq("id", id);
    fetchChannels();
  };

  const sendBroadcast = async () => {
    if (!broadcastMsg.trim()) return;
    setBroadcastStatus("Sending...");
    try {
      const { data, error } = await supabase.functions.invoke("admin-broadcast", {
        body: { password: ADMIN_PASSWORD, message: broadcastMsg },
      });
      if (error) throw error;
      setBroadcastStatus(`✅ Sent to ${data?.sent || 0} users, ${data?.failed || 0} failed`);
      setBroadcastMsg("");
    } catch (e: any) {
      setBroadcastStatus(`❌ Error: ${e.message}`);
    }
  };

  if (!authed) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8">
          <h1 className="text-2xl font-bold text-foreground mb-6 text-center">🔒 Admin Panel</h1>
          <input
            type="password"
            placeholder="Enter password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && password === ADMIN_PASSWORD && setAuthed(true)}
            className="w-full rounded-lg border border-border bg-background px-4 py-3 text-foreground mb-4"
          />
          <button
            onClick={() => password === ADMIN_PASSWORD ? setAuthed(true) : alert("Wrong password")}
            className="w-full rounded-lg bg-primary px-4 py-3 text-primary-foreground font-semibold hover:opacity-90 transition"
          >
            Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-foreground">🛡️ Admin Panel</h1>
          <button onClick={() => setAuthed(false)} className="text-sm text-muted-foreground hover:text-foreground">
            Logout
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6">
          {(["channels", "broadcast", "stats"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-lg font-medium text-sm transition ${
                tab === t ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              {t === "channels" ? "📢 Force Join" : t === "broadcast" ? "📣 Broadcast" : "📊 Stats"}
            </button>
          ))}
        </div>

        {/* Force Join Channels */}
        {tab === "channels" && (
          <div className="space-y-6">
            <div className="rounded-xl border border-border bg-card p-6">
              <h2 className="text-lg font-bold text-foreground mb-4">Add Force Join Channel</h2>
              <div className="grid gap-3">
                <input
                  placeholder="Channel ID (e.g., @channelname or -100xxxx)"
                  value={newChannel.channel_id}
                  onChange={(e) => setNewChannel({ ...newChannel, channel_id: e.target.value })}
                  className="w-full rounded-lg border border-border bg-background px-4 py-2.5 text-foreground text-sm"
                />
                <input
                  placeholder="Invite Link (e.g., https://t.me/channel)"
                  value={newChannel.channel_invite_link}
                  onChange={(e) => setNewChannel({ ...newChannel, channel_invite_link: e.target.value })}
                  className="w-full rounded-lg border border-border bg-background px-4 py-2.5 text-foreground text-sm"
                />
                <input
                  placeholder="Button Name (e.g., Join Our Channel)"
                  value={newChannel.button_name}
                  onChange={(e) => setNewChannel({ ...newChannel, button_name: e.target.value })}
                  className="w-full rounded-lg border border-border bg-background px-4 py-2.5 text-foreground text-sm"
                />
                <button
                  onClick={addChannel}
                  className="rounded-lg bg-primary px-4 py-2.5 text-primary-foreground font-semibold text-sm hover:opacity-90 transition"
                >
                  ➕ Add Channel
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {channels.length === 0 && (
                <p className="text-muted-foreground text-center py-8">No force join channels configured.</p>
              )}
              {channels.map((ch: any) => (
                <div key={ch.id} className="rounded-xl border border-border bg-card p-4 flex items-center justify-between">
                  <div>
                    <div className="font-medium text-foreground">{ch.button_name}</div>
                    <div className="text-sm text-muted-foreground">{ch.channel_id} • {ch.channel_invite_link}</div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => toggleChannel(ch.id, ch.is_active)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                        ch.is_active ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"
                      }`}
                    >
                      {ch.is_active ? "🟢 Active" : "🔴 Inactive"}
                    </button>
                    <button
                      onClick={() => deleteChannel(ch.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/20 text-red-400"
                    >
                      🗑
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Broadcast */}
        {tab === "broadcast" && (
          <div className="rounded-xl border border-border bg-card p-6">
            <h2 className="text-lg font-bold text-foreground mb-4">📣 Broadcast Message</h2>
            <textarea
              placeholder="Type your broadcast message..."
              value={broadcastMsg}
              onChange={(e) => setBroadcastMsg(e.target.value)}
              rows={5}
              className="w-full rounded-lg border border-border bg-background px-4 py-3 text-foreground text-sm mb-4 resize-none"
            />
            <button
              onClick={sendBroadcast}
              className="rounded-lg bg-primary px-6 py-2.5 text-primary-foreground font-semibold text-sm hover:opacity-90 transition"
            >
              📢 Send Broadcast
            </button>
            {broadcastStatus && (
              <p className="mt-3 text-sm text-muted-foreground">{broadcastStatus}</p>
            )}
          </div>
        )}

        {/* Stats */}
        {tab === "stats" && (
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-xl border border-border bg-card p-6 text-center">
              <div className="text-3xl font-bold text-foreground">{stats.users}</div>
              <div className="text-sm text-muted-foreground mt-1">Users</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-6 text-center">
              <div className="text-3xl font-bold text-foreground">{stats.sites}</div>
              <div className="text-sm text-muted-foreground mt-1">Websites</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-6 text-center">
              <div className="text-3xl font-bold text-foreground">{stats.bots}</div>
              <div className="text-sm text-muted-foreground mt-1">Bot Projects</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminPanel;
