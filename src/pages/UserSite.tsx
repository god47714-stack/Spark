import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

const UserSite = () => {
  const { subdomain } = useParams<{ subdomain: string }>();
  const [website, setWebsite] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    const fetchWebsite = async () => {
      if (!subdomain) return;

      const { data, error } = await supabase
        .from("websites")
        .select("*")
        .eq("subdomain", subdomain)
        .eq("is_published", true)
        .single();

      if (error || !data) {
        setNotFound(true);
      } else {
        setWebsite(data);
      }
      setLoading(false);
    };

    fetchWebsite();
  }, [subdomain]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background gap-4">
        <h1 className="text-4xl font-bold text-foreground">404</h1>
        <p className="text-muted-foreground">This site doesn't exist yet.</p>
      </div>
    );
  }

  const fullHtml = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${website.title || "Website"}</title>
      <style>${website.css_content || ""}</style>
    </head>
    <body>
      ${website.html_content || ""}
      <script>${website.js_content || ""}<\/script>
    </body>
    </html>
  `;

  return (
    <iframe
      srcDoc={fullHtml}
      className="w-full h-screen border-0"
      title={website.title || "User Website"}
      sandbox="allow-scripts allow-same-origin"
    />
  );
};

export default UserSite;
