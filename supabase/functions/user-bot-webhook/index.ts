import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    const url = new URL(req.url);
    const projectId = url.searchParams.get('project_id');

    if (!projectId) {
      return new Response(JSON.stringify({ error: 'Missing project_id' }), { status: 400, headers: corsHeaders });
    }

    // Get bot project
    const { data: project } = await supabase
      .from('bot_projects')
      .select('*')
      .eq('id', projectId)
      .single();

    if (!project || !project.webhook_active) {
      return new Response(JSON.stringify({ error: 'Project not found or inactive' }), { status: 404, headers: corsHeaders });
    }

    const update = await req.json();
    const message = update.message;
    if (!message) {
      return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
    }

    const chatId = message.chat.id;
    const text = message.text || '';

    // Parse response config
    let config: any = {};
    try {
      config = JSON.parse(project.bot_response_html || '{}');
    } catch {
      config = {};
    }

    let responseText = '';

    // Check commands
    if (config.commands && config.commands[text]) {
      responseText = config.commands[text];
    }
    // Check keywords
    else if (config.keywords) {
      const lowerText = text.toLowerCase();
      for (const [keyword, reply] of Object.entries(config.keywords)) {
        if (lowerText.includes(keyword.toLowerCase())) {
          responseText = reply as string;
          break;
        }
      }
    }

    // Default response
    if (!responseText) {
      responseText = config.default || 'Bot is running! Use /start to begin.';
    }

    // Send response using bot's own token
    await fetch(`https://api.telegram.org/bot${project.bot_token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: responseText,
      }),
    });

    return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
  } catch (error) {
    console.error('User bot webhook error:', error);
    return new Response(JSON.stringify({ error: String(error) }), { status: 500, headers: corsHeaders });
  }
});
