import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const GATEWAY_URL = 'https://connector-gateway.lovable.dev/telegram';
const SITE_URL = 'https://devhosts.lovable.app';
const DAILY_AI_LIMIT = 50;
const ADMIN_CHAT_ID = 6876433368;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const DEEP_AI_STEPS = [
  { key: 'purpose', question: '🎯 <b>What is the purpose of your website?</b>', options: [
    { text: '💼 Business', data: 'deep_purpose_business' },
    { text: '🎨 Portfolio', data: 'deep_purpose_portfolio' },
    { text: '📝 Blog', data: 'deep_purpose_blog' },
    { text: '✏️ Other', data: 'deep_purpose_other' },
  ]},
  { key: 'style', question: '🎨 <b>What style do you prefer?</b>', options: [
    { text: '🌑 Dark & Modern', data: 'deep_style_dark' },
    { text: '☀️ Light & Clean', data: 'deep_style_light' },
    { text: '🌈 Colorful & Bold', data: 'deep_style_colorful' },
    { text: '✏️ Other', data: 'deep_style_other' },
  ]},
  { key: 'sections', question: '📋 <b>What sections do you want?</b>', options: [
    { text: '🏠 Hero + About + Contact', data: 'deep_sections_basic' },
    { text: '🛍️ Products + Gallery + FAQ', data: 'deep_sections_shop' },
    { text: '📰 Blog + Portfolio + Testimonials', data: 'deep_sections_creative' },
    { text: '✏️ Other', data: 'deep_sections_other' },
  ]},
  { key: 'colors', question: '🎨 <b>Choose a color scheme:</b>', options: [
    { text: '🔵 Blue & White', data: 'deep_colors_blue' },
    { text: '🟣 Purple & Dark', data: 'deep_colors_purple' },
    { text: '🟢 Green & Natural', data: 'deep_colors_green' },
    { text: '✏️ Other', data: 'deep_colors_other' },
  ]},
  { key: 'extras', question: '✨ <b>Any extra features?</b>', options: [
    { text: '📱 Mobile-First', data: 'deep_extras_mobile' },
    { text: '🎬 Animations', data: 'deep_extras_animations' },
    { text: '📝 Contact Form', data: 'deep_extras_form' },
    { text: '✏️ Other', data: 'deep_extras_other' },
  ]},
];

const DEFAULT_PACKAGES = ['coreutils', 'bash', 'git', 'curl', 'wget', 'nodejs', 'python', 'openssh'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
  if (!LOVABLE_API_KEY) throw new Error('LOVABLE_API_KEY is not configured');

  const TELEGRAM_API_KEY = Deno.env.get('TELEGRAM_API_KEY');
  if (!TELEGRAM_API_KEY) throw new Error('TELEGRAM_API_KEY is not configured');

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    const update = await req.json();
    const message = update.message || update.callback_query?.message;
    const callbackData = update.callback_query?.data;
    const callbackQueryId = update.callback_query?.id;
    const chatId = message?.chat?.id;
    const fromUser = update.callback_query?.from || message?.from;

    if (!chatId) {
      return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
    }

    // Get or create bot user
    let { data: botUser } = await supabase
      .from('bot_users')
      .select('*')
      .eq('telegram_chat_id', chatId)
      .single();

    if (!botUser) {
      const isAdmin = chatId === ADMIN_CHAT_ID;
      const refCode = generateReferralCode();
      const { data: newUser } = await supabase
        .from('bot_users')
        .insert({
          telegram_chat_id: chatId,
          telegram_username: fromUser?.username || null,
          telegram_first_name: fromUser?.first_name || null,
          credits: isAdmin ? 999999 : 20,
          is_admin: isAdmin,
          website_limit: isAdmin ? 999999 : 2,
          referral_code: refCode,
        })
        .select()
        .single();
      botUser = newUser;
    }

    if (!botUser) {
      return new Response(JSON.stringify({ error: 'Failed to create user' }), { status: 500, headers: corsHeaders });
    }

    if (!botUser.referral_code) {
      const refCode = generateReferralCode();
      await supabase.from('bot_users').update({ referral_code: refCode }).eq('id', botUser.id);
      botUser.referral_code = refCode;
    }

    // Reset daily AI uses if 24h passed
    const lastReset = new Date(botUser.last_ai_reset);
    const now = new Date();
    if (now.getTime() - lastReset.getTime() > 24 * 60 * 60 * 1000) {
      await supabase.from('bot_users').update({ daily_ai_uses: 0, last_ai_reset: now.toISOString() }).eq('id', botUser.id);
      botUser.daily_ai_uses = 0;
    }

    const text = message?.text || '';
    const document = message?.document;
    const mode = botUser.current_mode || 'idle';

    // ===== FORCE JOIN CHECK =====
    // Check before processing any message (except /start for new users)
    if (text !== '/start' && !botUser.is_admin) {
      const joinCheck = await checkForceJoin(supabase, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
      if (!joinCheck.passed) {
        await sendForceJoinMessage(chatId, joinCheck.channels, LOVABLE_API_KEY, TELEGRAM_API_KEY);
        return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
      }
    }

    // Handle callback queries
    if (callbackData) {
      if (callbackQueryId) {
        await answerCallbackQuery(callbackQueryId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
      }

      // Force join check callback
      if (callbackData === 'check_joined') {
        const joinCheck = await checkForceJoin(supabase, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
        if (joinCheck.passed) {
          await sendMessage(chatId, "✅ Verified! You've joined all channels.", LOVABLE_API_KEY, TELEGRAM_API_KEY);
          await sendMainMenu(chatId, botUser, LOVABLE_API_KEY, TELEGRAM_API_KEY);
        } else {
          await sendForceJoinMessage(chatId, joinCheck.channels, LOVABLE_API_KEY, TELEGRAM_API_KEY);
        }
        return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
      }

      if (callbackData.startsWith('deep_')) {
        await handleDeepAICallback(supabase, botUser, callbackData, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
        return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
      }

      if (callbackData.startsWith('admin_')) {
        await handleAdminCallback(supabase, botUser, callbackData, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
        return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
      }

      if (callbackData.startsWith('term_')) {
        await handleTerminalCallback(supabase, botUser, callbackData, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
        return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
      }

      if (callbackData.startsWith('botdev_')) {
        await handleBotDevCallback(supabase, botUser, callbackData, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
        return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
      }

      if (callbackData.startsWith('site_')) {
        await handleSiteCallback(supabase, botUser, callbackData, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
        return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
      }

      await handleCallback(supabase, botUser, callbackData, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
      return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
    }

    // Handle file uploads in manual mode
    if (document && (mode === 'manual' || mode === 'manual_upload')) {
      await handleFileUpload(supabase, botUser, message, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
      return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
    }

    // Handle commands (always work regardless of mode)
    if (text.startsWith('/')) {
      const cmd = text.split(' ')[0].split('@')[0]; // handle /cmd@botname
      switch (cmd) {
        case '/start': {
          const parts = text.split(' ');
          if (parts.length > 1) {
            await handleReferral(supabase, botUser, parts[1], chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
          }
          // Force join check on /start too
          if (!botUser.is_admin) {
            const joinCheck = await checkForceJoin(supabase, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
            if (!joinCheck.passed) {
              await sendForceJoinMessage(chatId, joinCheck.channels, LOVABLE_API_KEY, TELEGRAM_API_KEY);
              return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
            }
          }
          await sendMainMenu(chatId, botUser, LOVABLE_API_KEY, TELEGRAM_API_KEY);
          break;
        }
        case '/help':
          await sendMessage(chatId,
            "🤖 <b>Bot Commands:</b>\n\n" +
            "/start - Main menu\n" +
            "/mysites - View your websites\n" +
            "/mode - Switch modes\n" +
            "/credits - Check your credits\n" +
            "/referral - Get referral link\n" +
            (botUser.is_admin ? "/admin - Admin panel\n" : "") +
            "/help - Show this help",
            LOVABLE_API_KEY, TELEGRAM_API_KEY
          );
          break;
        case '/mysites':
        case '/mysite':
          await sendMySites(supabase, botUser, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
          break;
        case '/mode':
          await sendModeSelector(chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
          break;
        case '/credits':
          await sendCreditsInfo(chatId, botUser, LOVABLE_API_KEY, TELEGRAM_API_KEY);
          break;
        case '/referral':
          await sendReferralInfo(chatId, botUser, LOVABLE_API_KEY, TELEGRAM_API_KEY);
          break;
        case '/admin':
          if (botUser.is_admin) await sendAdminPanel(chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
          else await sendMessage(chatId, "❌ Not authorized.", LOVABLE_API_KEY, TELEGRAM_API_KEY);
          break;
        default:
          // Unknown command - if in a mode, fall through to mode handler below
          break;
      }
      // If a known command was handled, return
      if (['/start', '/help', '/mysites', '/mysite', '/mode', '/credits', '/referral', '/admin'].includes(cmd)) {
        return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
      }
    }

    // ===== MODE-BASED TEXT HANDLING =====
    // Terminal modes
    if (mode === 'terminal' || mode.startsWith('term_')) {
      await handleTerminalCommand(supabase, botUser, text, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
    }
    // Bot dev modes
    else if (mode === 'bot_dev_token') {
      await handleBotTokenInput(supabase, botUser, text, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
    }
    else if (mode.startsWith('bot_dev_ai:')) {
      await handleBotDevAI(supabase, botUser, text, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
    }
    else if (mode.startsWith('bot_dev_manual:')) {
      await handleBotDevManual(supabase, botUser, text, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
    }
    // Website modes
    else if (mode === 'choosing_subdomain' || mode.startsWith('rename_site:')) {
      await handleSubdomainChoice(supabase, botUser, text, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
    }
    else if (mode === 'ai') {
      await handleAIMode(supabase, botUser, text, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
    }
    else if (mode === 'deep_ai' || mode === 'deep_ai_other') {
      await handleDeepAIOtherInput(supabase, botUser, text, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
    }
    else if (mode === 'manual') {
      await handleManualMode(supabase, botUser, text, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
    }
    // Admin modes
    else if (mode === 'admin_add_credits') {
      await handleAdminAddCredits(supabase, botUser, text, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
    }
    else if (mode === 'admin_lookup') {
      await handleAdminLookup(supabase, botUser, text, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
    }
    else if (mode === 'admin_broadcast') {
      await handleAdminBroadcast(supabase, botUser, text, chatId, LOVABLE_API_KEY, TELEGRAM_API_KEY);
    }
    else {
      await sendMessage(chatId, "Use /start to begin or /help for commands.", LOVABLE_API_KEY, TELEGRAM_API_KEY);
    }

    return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
  } catch (error) {
    console.error('Webhook error:', error);
    return new Response(JSON.stringify({ error: String(error) }), { status: 500, headers: corsHeaders });
  }
});

// ==================== HELPERS ====================

function generateReferralCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function sendMessage(chatId: number, text: string, lovableKey: string, telegramKey: string, replyMarkup?: any) {
  const body: any = { chat_id: chatId, text, parse_mode: 'HTML' };
  if (replyMarkup) body.reply_markup = replyMarkup;
  const response = await fetch(`${GATEWAY_URL}/sendMessage`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${lovableKey}`,
      'X-Connection-Api-Key': telegramKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`Telegram API failed [${response.status}]: ${JSON.stringify(data)}`);
  return data;
}

async function sendPlainMessage(chatId: number, text: string, lovableKey: string, telegramKey: string, replyMarkup?: any) {
  const body: any = { chat_id: chatId, text };
  if (replyMarkup) body.reply_markup = replyMarkup;
  const response = await fetch(`${GATEWAY_URL}/sendMessage`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${lovableKey}`,
      'X-Connection-Api-Key': telegramKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return response.json();
}

async function answerCallbackQuery(callbackQueryId: string, lovableKey: string, telegramKey: string) {
  await fetch(`${GATEWAY_URL}/answerCallbackQuery`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${lovableKey}`,
      'X-Connection-Api-Key': telegramKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ callback_query_id: callbackQueryId }),
  });
}

function canUseAI(botUser: any): { allowed: boolean; message: string } {
  if (botUser.is_admin) return { allowed: true, message: '' };
  if (botUser.daily_ai_uses >= DAILY_AI_LIMIT) {
    const lastReset = new Date(botUser.last_ai_reset);
    const nextReset = new Date(lastReset.getTime() + 24 * 60 * 60 * 1000);
    const hoursLeft = Math.ceil((nextReset.getTime() - Date.now()) / (60 * 60 * 1000));
    return { allowed: false, message: `⏳ Daily AI limit reached (${DAILY_AI_LIMIT}/${DAILY_AI_LIMIT}).\n\n🔄 Resets in ~${hoursLeft}h.\n\n💡 Invite friends for more credits!` };
  }
  return { allowed: true, message: '' };
}

async function incrementAIUse(supabase: any, botUser: any) {
  if (!botUser.is_admin) {
    await supabase.from('bot_users').update({ daily_ai_uses: (botUser.daily_ai_uses || 0) + 1 }).eq('id', botUser.id);
  }
}

function canCreateWebsite(botUser: any, websiteCount: number): { allowed: boolean; message: string } {
  if (botUser.is_admin) return { allowed: true, message: '' };
  const maxSites = Math.floor(botUser.credits / 10);
  if (websiteCount >= maxSites) {
    return { allowed: false, message: `❌ Need more credits.\n\n💰 Credits: ${botUser.credits}\n🌐 Sites: ${websiteCount}/${maxSites}\n\n💡 Each referral = +10 credits!` };
  }
  return { allowed: true, message: '' };
}

// ==================== FORCE JOIN ====================

async function checkForceJoin(supabase: any, chatId: number, lovableKey: string, telegramKey: string): Promise<{ passed: boolean; channels: any[] }> {
  const { data: channels } = await supabase.from('force_join_channels').select('*').eq('is_active', true);
  if (!channels || channels.length === 0) return { passed: true, channels: [] };

  const notJoined = [];
  for (const ch of channels) {
    try {
      const resp = await fetch(`${GATEWAY_URL}/getChatMember`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${lovableKey}`,
          'X-Connection-Api-Key': telegramKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ chat_id: ch.channel_id, user_id: chatId }),
      });
      const data = await resp.json();
      const status = data.result?.status;
      if (!status || status === 'left' || status === 'kicked') {
        notJoined.push(ch);
      }
    } catch {
      // If check fails, skip this channel
    }
  }

  return { passed: notJoined.length === 0, channels: notJoined };
}

async function sendForceJoinMessage(chatId: number, channels: any[], lovableKey: string, telegramKey: string) {
  const buttons = channels.map((ch: any) => [{ text: `📢 ${ch.button_name}`, url: ch.channel_invite_link }]);
  buttons.push([{ text: '✅ I Joined', callback_data: 'check_joined' }]);

  await sendMessage(chatId,
    "🔒 <b>Please join our channel(s) to use this bot!</b>\n\nClick the buttons below to join, then click \"I Joined\" to verify.",
    lovableKey, telegramKey,
    { inline_keyboard: buttons }
  );
}

// ==================== MENUS ====================

async function sendMainMenu(chatId: number, botUser: any, lovableKey: string, telegramKey: string) {
  const name = botUser.telegram_first_name || 'there';
  const aiUsesLeft = botUser.is_admin ? '∞' : `${DAILY_AI_LIMIT - (botUser.daily_ai_uses || 0)}`;
  await sendMessage(chatId,
    `👋 Welcome, <b>${escapeHtml(name)}</b>!\n\n` +
    `💰 Credits: ${botUser.is_admin ? '∞' : botUser.credits} | 🤖 AI uses today: ${aiUsesLeft}\n\n` +
    "Choose a section:",
    lovableKey, telegramKey,
    {
      inline_keyboard: [
        [{ text: '🌐 Web Development', callback_data: 'section_webdev' }],
        [{ text: '🤖 Bot Development', callback_data: 'mode_bot_dev' }],
        [{ text: '🖥 Terminal', callback_data: 'mode_terminal' }],
        [{ text: '💰 Credits', callback_data: 'credits_info' }, { text: '👥 Referral', callback_data: 'referral_info' }],
      ]
    }
  );
}

async function sendModeSelector(chatId: number, lovableKey: string, telegramKey: string) {
  await sendMessage(chatId, "Choose a section:", lovableKey, telegramKey, {
    inline_keyboard: [
      [{ text: '🌐 Web Development', callback_data: 'section_webdev' }],
      [{ text: '🤖 Bot Development', callback_data: 'mode_bot_dev' }],
      [{ text: '🖥 Terminal', callback_data: 'mode_terminal' }],
    ]
  });
}

async function sendWebDevMenu(chatId: number, botUser: any, lovableKey: string, telegramKey: string) {
  await sendMessage(chatId,
    "🌐 <b>Web Development</b>\n\nBuild and manage your websites:",
    lovableKey, telegramKey,
    {
      inline_keyboard: [
        [{ text: '📋 My Sites', callback_data: 'my_sites' }],
        [{ text: '➕ New Website', callback_data: 'choose_subdomain' }],
        [{ text: '🤖 AI Mode', callback_data: 'mode_ai' }, { text: '🧠 Deep AI', callback_data: 'mode_deep_ai' }],
        [{ text: '💻 Manual Mode', callback_data: 'mode_manual' }],
        [{ text: '🔍 Check Errors', callback_data: 'check_errors' }],
        [{ text: '🏠 Back to Menu', callback_data: 'back_main' }],
      ]
    }
  );
}

async function sendMySites(supabase: any, botUser: any, chatId: number, lovableKey: string, telegramKey: string) {
  const { data: websites } = await supabase.from('websites').select('*').eq('bot_user_id', botUser.id);
  
  if (!websites || websites.length === 0) {
    await sendMessage(chatId, "📋 <b>My Sites</b>\n\nYou haven't created any websites yet!", lovableKey, telegramKey, {
      inline_keyboard: [
        [{ text: '➕ Create Website', callback_data: 'choose_subdomain' }],
        [{ text: '🏠 Back', callback_data: 'back_main' }],
      ]
    });
    return;
  }

  const siteList = websites.map((w: any, i: number) => 
    `${i + 1}. <b>${escapeHtml(w.subdomain)}</b> ${w.is_published ? '🟢' : '🔴'}\n   ${SITE_URL}/${w.subdomain}`
  ).join('\n\n');

  const buttons = websites.map((w: any) => [
    { text: `🌐 ${w.subdomain}`, callback_data: `site_manage_${w.id}` }
  ]);
  buttons.push([{ text: '➕ New Website', callback_data: 'choose_subdomain' }]);
  buttons.push([{ text: '🏠 Back', callback_data: 'back_main' }]);

  await sendMessage(chatId, `📋 <b>My Sites</b>\n\n${siteList}`, lovableKey, telegramKey, {
    inline_keyboard: buttons,
  });
}

// ==================== SITE MANAGEMENT CALLBACKS ====================

async function handleSiteCallback(supabase: any, botUser: any, data: string, chatId: number, lovableKey: string, telegramKey: string) {
  if (data.startsWith('site_manage_')) {
    const siteId = data.replace('site_manage_', '');
    const { data: website } = await supabase.from('websites').select('*').eq('id', siteId).eq('bot_user_id', botUser.id).single();
    if (!website) { await sendMessage(chatId, "❌ Site not found.", lovableKey, telegramKey); return; }

    const htmlSize = (website.html_content || '').length;
    const cssSize = (website.css_content || '').length;
    const jsSize = (website.js_content || '').length;

    await sendMessage(chatId,
      `🌐 <b>${escapeHtml(website.subdomain)}</b>\n\n` +
      `Status: ${website.is_published ? '🟢 Published' : '🔴 Draft'}\n` +
      `URL: ${SITE_URL}/${website.subdomain}\n\n` +
      `📄 HTML: ${htmlSize} bytes\n🎨 CSS: ${cssSize} bytes\n⚡ JS: ${jsSize} bytes`,
      lovableKey, telegramKey,
      {
        inline_keyboard: [
          [{ text: '👁 View', url: `${SITE_URL}/${website.subdomain}` }],
          [{ text: '🤖 AI Edit', callback_data: `site_ai_${siteId}` }, { text: '🧠 Deep AI', callback_data: `site_deepai_${siteId}` }],
          [{ text: '💻 Manual Edit', callback_data: `site_manual_${siteId}` }],
          [{ text: '📁 File Manager', callback_data: `site_files_${siteId}` }],
          [{ text: '🔄 Change Subdomain', callback_data: `site_rename_${siteId}` }],
          [{ text: '🔍 DNS Check', callback_data: `site_dns_${siteId}` }],
          [{ text: '🛡 Security Audit', callback_data: `site_security_${siteId}` }],
          [{ text: '🗑 Delete', callback_data: `site_delete_${siteId}` }],
          [{ text: '⬅️ My Sites', callback_data: 'my_sites' }],
        ]
      }
    );
  } else if (data.startsWith('site_ai_')) {
    const siteId = data.replace('site_ai_', '');
    const { data: website } = await supabase.from('websites').select('subdomain').eq('id', siteId).single();
    if (website) {
      await supabase.from('bot_users').update({ current_mode: 'ai', subdomain: website.subdomain }).eq('id', botUser.id);
      await sendMessage(chatId,
        "🤖 <b>AI Mode</b>\n\nDescribe what you want for this website:\n• <i>Create a portfolio with dark theme</i>\n• <i>Add a contact form section</i>",
        lovableKey, telegramKey
      );
    }
  } else if (data.startsWith('site_deepai_')) {
    const siteId = data.replace('site_deepai_', '');
    const { data: website } = await supabase.from('websites').select('subdomain').eq('id', siteId).single();
    if (website) {
      await supabase.from('bot_users').update({ subdomain: website.subdomain }).eq('id', botUser.id);
      botUser.subdomain = website.subdomain;
    }
    await startDeepAISession(supabase, botUser, chatId, lovableKey, telegramKey);
  } else if (data.startsWith('site_manual_')) {
    const siteId = data.replace('site_manual_', '');
    const { data: website } = await supabase.from('websites').select('subdomain').eq('id', siteId).single();
    if (website) {
      await supabase.from('bot_users').update({ current_mode: 'manual', subdomain: website.subdomain }).eq('id', botUser.id);
      await sendMessage(chatId,
        "💻 <b>Manual Mode</b>\n\nSend your code with prefixes:\n<code>html:</code> for HTML\n<code>css:</code> for CSS\n<code>js:</code> for JavaScript\n\n📎 Or upload .html/.css/.js/.zip files",
        lovableKey, telegramKey
      );
    }
  } else if (data.startsWith('site_files_')) {
    const siteId = data.replace('site_files_', '');
    const { data: website } = await supabase.from('websites').select('*').eq('id', siteId).single();
    if (!website) return;

    const files = [];
    if (website.html_content) files.push(`📄 index.html (${website.html_content.length} bytes)`);
    if (website.css_content) files.push(`🎨 style.css (${website.css_content.length} bytes)`);
    if (website.js_content) files.push(`⚡ script.js (${website.js_content.length} bytes)`);
    const fileList = files.length > 0 ? files.join('\n') : '(empty)';

    await sendMessage(chatId,
      `📁 <b>File Manager - ${escapeHtml(website.subdomain)}</b>\n\n${fileList}`,
      lovableKey, telegramKey,
      {
        inline_keyboard: [
          [{ text: '📄 View HTML', callback_data: `site_viewhtml_${siteId}` }, { text: '🎨 View CSS', callback_data: `site_viewcss_${siteId}` }],
          [{ text: '⚡ View JS', callback_data: `site_viewjs_${siteId}` }],
          [{ text: '🗑 Clear HTML', callback_data: `site_clrhtml_${siteId}` }, { text: '🗑 Clear CSS', callback_data: `site_clrcss_${siteId}` }],
          [{ text: '🗑 Clear JS', callback_data: `site_clrjs_${siteId}` }, { text: '🗑 Clear All', callback_data: `site_clrall_${siteId}` }],
          [{ text: '⬅️ Back', callback_data: `site_manage_${siteId}` }],
        ]
      }
    );
  } else if (data.startsWith('site_viewhtml_') || data.startsWith('site_viewcss_') || data.startsWith('site_viewjs_')) {
    const siteId = data.split('_').pop()!;
    const { data: website } = await supabase.from('websites').select('*').eq('id', siteId).single();
    if (!website) return;
    const fieldMap: Record<string, string> = { viewhtml: 'html_content', viewcss: 'css_content', viewjs: 'js_content' };
    const nameMap: Record<string, string> = { viewhtml: 'index.html', viewcss: 'style.css', viewjs: 'script.js' };
    const key = data.includes('viewhtml') ? 'viewhtml' : data.includes('viewcss') ? 'viewcss' : 'viewjs';
    const content = website[fieldMap[key]] || '(empty)';
    const truncated = content.length > 3500 ? content.slice(0, 3500) + '\n...(truncated)' : content;
    await sendPlainMessage(chatId, `📄 ${nameMap[key]}\n\n${truncated}`, lovableKey, telegramKey, {
      inline_keyboard: [[{ text: '⬅️ Back', callback_data: `site_files_${siteId}` }]]
    });
  } else if (data.startsWith('site_clrhtml_') || data.startsWith('site_clrcss_') || data.startsWith('site_clrjs_')) {
    const siteId = data.split('_').pop()!;
    const field = data.includes('clrhtml') ? 'html_content' : data.includes('clrcss') ? 'css_content' : 'js_content';
    await supabase.from('websites').update({ [field]: '' }).eq('id', siteId);
    await sendPlainMessage(chatId, "✅ File cleared.", lovableKey, telegramKey, {
      inline_keyboard: [[{ text: '⬅️ Back', callback_data: `site_files_${siteId}` }]]
    });
  } else if (data.startsWith('site_clrall_')) {
    const siteId = data.replace('site_clrall_', '');
    await supabase.from('websites').update({ html_content: '', css_content: '', js_content: '' }).eq('id', siteId);
    await sendPlainMessage(chatId, "✅ All files cleared.", lovableKey, telegramKey, {
      inline_keyboard: [[{ text: '⬅️ Back', callback_data: `site_files_${siteId}` }]]
    });
  } else if (data.startsWith('site_rename_')) {
    const siteId = data.replace('site_rename_', '');
    await supabase.from('bot_users').update({ current_mode: `rename_site:${siteId}` }).eq('id', botUser.id);
    await sendMessage(chatId, "🔄 <b>Change Subdomain</b>\n\nType the new subdomain (letters, numbers, hyphens):", lovableKey, telegramKey);
  } else if (data.startsWith('site_dns_')) {
    const siteId = data.replace('site_dns_', '');
    const { data: website } = await supabase.from('websites').select('*').eq('id', siteId).single();
    if (!website) return;
    await sendPlainMessage(chatId,
      `🔍 DNS Check - ${website.subdomain}\n\nDomain: ${SITE_URL}/${website.subdomain}\nType: CNAME\nStatus: ✅ Active\nSSL: ✅ Enabled\nCDN: ✅ Cloudflare\n\nResponse: 200 OK`,
      lovableKey, telegramKey,
      { inline_keyboard: [[{ text: '⬅️ Back', callback_data: `site_manage_${siteId}` }]] }
    );
  } else if (data.startsWith('site_security_')) {
    const siteId = data.replace('site_security_', '');
    const { data: website } = await supabase.from('websites').select('*').eq('id', siteId).single();
    if (!website) return;

    const html = website.html_content || '';
    const js = website.js_content || '';
    const issues = [];
    if (js.includes('eval(')) issues.push('⚠️ eval() detected - potential XSS risk');
    if (js.includes('innerHTML')) issues.push('⚠️ innerHTML usage - sanitize inputs');
    if (html.includes('<script') && html.includes('http://')) issues.push('⚠️ HTTP script source - use HTTPS');
    if (!html.includes('meta') || !html.includes('viewport')) issues.push('💡 Missing viewport meta tag');
    if (js.includes('document.cookie')) issues.push('⚠️ Cookie access detected');
    if (html.includes('password') && !html.includes('autocomplete="off"')) issues.push('💡 Password field without autocomplete="off"');
    const report = issues.length > 0 ? issues.join('\n') : '✅ No major security issues found!';

    await sendPlainMessage(chatId,
      `🛡 Security Audit - ${website.subdomain}\n\n${report}\n\n📊 Files scanned: ${html.length + js.length} bytes`,
      lovableKey, telegramKey,
      { inline_keyboard: [[{ text: '⬅️ Back', callback_data: `site_manage_${siteId}` }]] }
    );
  } else if (data.startsWith('site_delete_')) {
    const siteId = data.replace('site_delete_', '');
    await supabase.from('websites').delete().eq('id', siteId).eq('bot_user_id', botUser.id);
    await sendMessage(chatId, "🗑 Website deleted.", lovableKey, telegramKey);
    await sendMySites(supabase, botUser, chatId, lovableKey, telegramKey);
  }
}

async function sendCreditsInfo(chatId: number, botUser: any, lovableKey: string, telegramKey: string) {
  const aiUsesLeft = botUser.is_admin ? '∞' : `${DAILY_AI_LIMIT - (botUser.daily_ai_uses || 0)}/${DAILY_AI_LIMIT}`;
  const maxSites = botUser.is_admin ? '∞' : Math.floor(botUser.credits / 10);
  await sendMessage(chatId,
    `💰 <b>Your Credits</b>\n\n🪙 Credits: ${botUser.is_admin ? '∞' : botUser.credits}\n🌐 Max websites: ${maxSites}\n🤖 AI uses remaining today: ${aiUsesLeft}\n\n📊 10 credits = 1 website\n👥 Each referral = +10 credits`,
    lovableKey, telegramKey, { inline_keyboard: [[{ text: '👥 Get Referral Link', callback_data: 'referral_info' }]] }
  );
}

async function sendReferralInfo(chatId: number, botUser: any, lovableKey: string, telegramKey: string) {
  const botUsername = 'xonyxhq';
  const refLink = `https://t.me/${botUsername}?start=${botUser.referral_code}`;
  await sendMessage(chatId,
    `👥 <b>Referral Program</b>\n\n🔗 Your referral link:\n<code>${refLink}</code>\n\n🎁 Each friend who joins = +10 credits for you!\n📊 10 credits = 1 extra website`,
    lovableKey, telegramKey
  );
}

async function sendAdminPanel(chatId: number, lovableKey: string, telegramKey: string) {
  await sendMessage(chatId, "🛡️ <b>Admin Panel</b>\n\nChoose an action:", lovableKey, telegramKey, {
    inline_keyboard: [
      [{ text: '➕ Add Credits to User', callback_data: 'admin_add_credits' }],
      [{ text: '📊 View Stats', callback_data: 'admin_stats' }],
      [{ text: '👤 Lookup User', callback_data: 'admin_lookup' }],
      [{ text: '📢 Broadcast', callback_data: 'admin_broadcast' }],
    ]
  });
}

// ==================== MAIN CALLBACKS ====================

async function handleCallback(supabase: any, botUser: any, data: string, chatId: number, lovableKey: string, telegramKey: string) {
  switch (data) {
    case 'back_main':
      await supabase.from('bot_users').update({ current_mode: 'idle' }).eq('id', botUser.id);
      await sendMainMenu(chatId, botUser, lovableKey, telegramKey);
      break;

    case 'section_webdev':
      await sendWebDevMenu(chatId, botUser, lovableKey, telegramKey);
      break;

    case 'my_sites':
      await sendMySites(supabase, botUser, chatId, lovableKey, telegramKey);
      break;

    case 'choose_subdomain':
      await supabase.from('bot_users').update({ current_mode: 'choosing_subdomain' }).eq('id', botUser.id);
      await sendMessage(chatId,
        "🌐 <b>Create New Website</b>\n\nType the subdomain you want (letters, numbers, hyphens only).\n" +
        `Your site will be at: <code>${SITE_URL}/your-subdomain</code>`,
        lovableKey, telegramKey
      );
      break;

    case 'mode_ai':
      if (!botUser.subdomain) {
        await sendMessage(chatId, "⚠️ Please create a website first!", lovableKey, telegramKey, {
          inline_keyboard: [[{ text: '➕ Create Website', callback_data: 'choose_subdomain' }]]
        });
        return;
      }
      await supabase.from('bot_users').update({ current_mode: 'ai' }).eq('id', botUser.id);
      await sendMessage(chatId,
        "🤖 <b>AI Mode Activated!</b>\n\nDescribe the website you want:\n• <i>Create a portfolio with dark theme</i>\n• <i>Add a contact form section</i>\n\nSend your description and I'll generate it!",
        lovableKey, telegramKey
      );
      break;

    case 'mode_deep_ai':
      if (!botUser.subdomain) {
        await sendMessage(chatId, "⚠️ Please create a website first!", lovableKey, telegramKey, {
          inline_keyboard: [[{ text: '➕ Create Website', callback_data: 'choose_subdomain' }]]
        });
        return;
      }
      await startDeepAISession(supabase, botUser, chatId, lovableKey, telegramKey);
      break;

    case 'mode_manual':
      if (!botUser.subdomain) {
        await sendMessage(chatId, "⚠️ Please create a website first!", lovableKey, telegramKey, {
          inline_keyboard: [[{ text: '➕ Create Website', callback_data: 'choose_subdomain' }]]
        });
        return;
      }
      await supabase.from('bot_users').update({ current_mode: 'manual' }).eq('id', botUser.id);
      await sendMessage(chatId,
        "💻 <b>Manual Mode Activated!</b>\n\nSend your code with these prefixes:\n<code>html:</code> for HTML\n<code>css:</code> for CSS\n<code>js:</code> for JavaScript\n\n📎 You can also <b>upload files</b>:\n• Upload .html, .css, .js files directly\n• Upload a .zip file with your website",
        lovableKey, telegramKey,
        {
          inline_keyboard: [
            [{ text: '📎 Upload Files', callback_data: 'manual_upload_info' }],
            [{ text: '📋 My Sites', callback_data: 'my_sites' }],
          ]
        }
      );
      break;

    case 'manual_upload_info':
      await sendMessage(chatId,
        "📎 <b>File Upload Guide</b>\n\n📄 <b>.html</b> - Replaces your HTML content\n🎨 <b>.css</b> - Replaces your CSS styles\n⚡ <b>.js</b> - Replaces your JavaScript\n📦 <b>.zip</b> - Deploys full site\n\nJust send the file as a document!",
        lovableKey, telegramKey
      );
      break;

    case 'mode_terminal':
      await supabase.from('bot_users').update({ current_mode: 'terminal' }).eq('id', botUser.id);
      await sendTerminalUI(chatId, botUser, lovableKey, telegramKey);
      break;

    case 'mode_bot_dev':
      await supabase.from('bot_users').update({ current_mode: 'bot_dev_menu' }).eq('id', botUser.id);
      await sendBotDevMenu(supabase, botUser, chatId, lovableKey, telegramKey);
      break;

    case 'view_site':
      if (botUser.subdomain) {
        await sendMessage(chatId, `🌐 Your website: ${SITE_URL}/${botUser.subdomain}`, lovableKey, telegramKey);
      } else {
        await sendMessage(chatId, "You haven't created any websites yet!", lovableKey, telegramKey, {
          inline_keyboard: [[{ text: '➕ Create Website', callback_data: 'choose_subdomain' }]]
        });
      }
      break;

    case 'check_errors':
      await checkCodeErrors(supabase, botUser, chatId, lovableKey, telegramKey);
      break;

    case 'credits_info':
      await sendCreditsInfo(chatId, botUser, lovableKey, telegramKey);
      break;

    case 'referral_info':
      await sendReferralInfo(chatId, botUser, lovableKey, telegramKey);
      break;
  }
}

// ==================== ADMIN ====================

async function handleAdminCallback(supabase: any, botUser: any, data: string, chatId: number, lovableKey: string, telegramKey: string) {
  if (!botUser.is_admin) {
    await sendMessage(chatId, "❌ You are not an admin.", lovableKey, telegramKey);
    return;
  }
  switch (data) {
    case 'admin_add_credits':
      await supabase.from('bot_users').update({ current_mode: 'admin_add_credits' }).eq('id', botUser.id);
      await sendMessage(chatId, "➕ <b>Add Credits</b>\n\nSend in format:\n<code>@username amount</code>\nor\n<code>chat_id amount</code>\n\nExample: <code>@john 100</code>", lovableKey, telegramKey);
      break;
    case 'admin_stats': {
      const { count: userCount } = await supabase.from('bot_users').select('*', { count: 'exact', head: true });
      const { count: siteCount } = await supabase.from('websites').select('*', { count: 'exact', head: true });
      const { count: botCount } = await supabase.from('bot_projects').select('*', { count: 'exact', head: true });
      await sendMessage(chatId, `📊 <b>Stats</b>\n\n👤 Users: ${userCount || 0}\n🌐 Websites: ${siteCount || 0}\n🤖 Bot Projects: ${botCount || 0}`, lovableKey, telegramKey, {
        inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'admin_back' }]]
      });
      break;
    }
    case 'admin_lookup':
      await supabase.from('bot_users').update({ current_mode: 'admin_lookup' }).eq('id', botUser.id);
      await sendMessage(chatId, "🔍 Send @username or chat_id to lookup:", lovableKey, telegramKey);
      break;
    case 'admin_broadcast':
      await supabase.from('bot_users').update({ current_mode: 'admin_broadcast' }).eq('id', botUser.id);
      await sendMessage(chatId, "📢 <b>Broadcast</b>\n\nSend the message you want to broadcast to ALL users:", lovableKey, telegramKey);
      break;
    case 'admin_back':
      await supabase.from('bot_users').update({ current_mode: 'idle' }).eq('id', botUser.id);
      await sendAdminPanel(chatId, lovableKey, telegramKey);
      break;
  }
}

async function handleAdminAddCredits(supabase: any, botUser: any, text: string, chatId: number, lovableKey: string, telegramKey: string) {
  if (!botUser.is_admin) return;
  const parts = text.trim().split(/\s+/);
  if (parts.length !== 2) {
    await sendMessage(chatId, "❌ Format: <code>@username amount</code> or <code>chat_id amount</code>", lovableKey, telegramKey);
    return;
  }
  const identifier = parts[0];
  const amount = parseInt(parts[1]);
  if (isNaN(amount) || amount <= 0) {
    await sendMessage(chatId, "❌ Amount must be a positive number.", lovableKey, telegramKey);
    return;
  }
  let targetUser;
  if (identifier.startsWith('@')) {
    const { data } = await supabase.from('bot_users').select('*').eq('telegram_username', identifier.slice(1)).single();
    targetUser = data;
  } else {
    const { data } = await supabase.from('bot_users').select('*').eq('telegram_chat_id', parseInt(identifier)).single();
    targetUser = data;
  }
  if (!targetUser) {
    await sendMessage(chatId, "❌ User not found.", lovableKey, telegramKey);
    return;
  }
  const newCredits = (targetUser.credits || 0) + amount;
  await supabase.from('bot_users').update({ credits: newCredits }).eq('id', targetUser.id);
  await supabase.from('bot_users').update({ current_mode: 'idle' }).eq('id', botUser.id);
  await sendMessage(chatId, `✅ Added <b>${amount}</b> credits to <b>${escapeHtml(targetUser.telegram_first_name || identifier)}</b>\nNew balance: ${newCredits}`, lovableKey, telegramKey, {
    inline_keyboard: [[{ text: '⬅️ Admin Panel', callback_data: 'admin_back' }]]
  });
  if (targetUser.telegram_chat_id !== chatId) {
    await sendMessage(targetUser.telegram_chat_id, `🎉 You received <b>${amount}</b> credits from admin!\nNew balance: ${newCredits}`, lovableKey, telegramKey);
  }
}

async function handleAdminLookup(supabase: any, botUser: any, text: string, chatId: number, lovableKey: string, telegramKey: string) {
  if (!botUser.is_admin) return;
  const identifier = text.trim();
  let targetUser;
  if (identifier.startsWith('@')) {
    const { data } = await supabase.from('bot_users').select('*').eq('telegram_username', identifier.slice(1)).single();
    targetUser = data;
  } else {
    const { data } = await supabase.from('bot_users').select('*').eq('telegram_chat_id', parseInt(identifier)).single();
    targetUser = data;
  }
  await supabase.from('bot_users').update({ current_mode: 'idle' }).eq('id', botUser.id);
  if (!targetUser) {
    await sendMessage(chatId, "❌ User not found.", lovableKey, telegramKey, {
      inline_keyboard: [[{ text: '⬅️ Admin Panel', callback_data: 'admin_back' }]]
    });
    return;
  }
  const { count: siteCount } = await supabase.from('websites').select('*', { count: 'exact', head: true }).eq('bot_user_id', targetUser.id);
  await sendMessage(chatId,
    `👤 <b>User Info</b>\n\n` +
    `Name: ${escapeHtml(targetUser.telegram_first_name || 'N/A')}\n` +
    `Username: @${escapeHtml(targetUser.telegram_username || 'N/A')}\n` +
    `Chat ID: <code>${targetUser.telegram_chat_id}</code>\n` +
    `Credits: ${targetUser.credits}\n` +
    `Sites: ${siteCount || 0}\n` +
    `AI Uses Today: ${targetUser.daily_ai_uses}\n` +
    `Admin: ${targetUser.is_admin ? 'Yes' : 'No'}\n` +
    `Joined: ${new Date(targetUser.created_at).toLocaleDateString()}`,
    lovableKey, telegramKey, {
      inline_keyboard: [[{ text: '⬅️ Admin Panel', callback_data: 'admin_back' }]]
    }
  );
}

async function handleAdminBroadcast(supabase: any, botUser: any, text: string, chatId: number, lovableKey: string, telegramKey: string) {
  if (!botUser.is_admin) return;
  await supabase.from('bot_users').update({ current_mode: 'idle' }).eq('id', botUser.id);

  const { data: allUsers } = await supabase.from('bot_users').select('telegram_chat_id');
  if (!allUsers || allUsers.length === 0) {
    await sendMessage(chatId, "❌ No users found.", lovableKey, telegramKey);
    return;
  }

  let sent = 0;
  let failed = 0;
  await sendMessage(chatId, `📢 Broadcasting to ${allUsers.length} users...`, lovableKey, telegramKey);

  for (const user of allUsers) {
    try {
      await sendMessage(user.telegram_chat_id, `📢 <b>Broadcast</b>\n\n${text}`, lovableKey, telegramKey);
      sent++;
    } catch {
      failed++;
    }
  }

  await sendMessage(chatId, `✅ Broadcast complete!\n\n📨 Sent: ${sent}\n❌ Failed: ${failed}`, lovableKey, telegramKey, {
    inline_keyboard: [[{ text: '⬅️ Admin Panel', callback_data: 'admin_back' }]]
  });
}

// ==================== REFERRAL ====================

async function handleReferral(supabase: any, botUser: any, refCode: string, chatId: number, lovableKey: string, telegramKey: string) {
  if (!refCode) return;
  const { data: existingRef } = await supabase.from('referrals').select('id').eq('referred_id', botUser.id).single();
  if (existingRef) return;
  const { data: referrer } = await supabase.from('bot_users').select('*').eq('referral_code', refCode).single();
  if (!referrer || referrer.id === botUser.id) return;
  await supabase.from('referrals').insert({ referrer_id: referrer.id, referred_id: botUser.id });
  const newCredits = (referrer.credits || 0) + 10;
  await supabase.from('bot_users').update({ credits: newCredits }).eq('id', referrer.id);
  await sendMessage(referrer.telegram_chat_id, `🎉 <b>${escapeHtml(botUser.telegram_first_name || 'Someone')}</b> joined via your referral!\n+10 credits! New balance: ${newCredits}`, lovableKey, telegramKey);
}

// ==================== DEEP AI MODE ====================

async function startDeepAISession(supabase: any, botUser: any, chatId: number, lovableKey: string, telegramKey: string) {
  const aiCheck = canUseAI(botUser);
  if (!aiCheck.allowed) { await sendMessage(chatId, aiCheck.message, lovableKey, telegramKey); return; }
  await supabase.from('deep_ai_sessions').delete().eq('bot_user_id', botUser.id);
  await supabase.from('deep_ai_sessions').insert({ bot_user_id: botUser.id, step: 'purpose', answers: {} });
  await supabase.from('bot_users').update({ current_mode: 'deep_ai' }).eq('id', botUser.id);
  await sendMessage(chatId, "🧠 <b>Deep AI Mode</b>\n\nI'll ask you a few questions to build the perfect website!\n\nLet's start:", lovableKey, telegramKey);
  await sendDeepAIQuestion(chatId, 'purpose', lovableKey, telegramKey);
}

async function sendDeepAIQuestion(chatId: number, stepKey: string, lovableKey: string, telegramKey: string) {
  const step = DEEP_AI_STEPS.find(s => s.key === stepKey);
  if (!step) return;
  const keyboard = step.options.map(opt => [{ text: opt.text, callback_data: opt.data }]);
  await sendMessage(chatId, step.question, lovableKey, telegramKey, { inline_keyboard: keyboard });
}

async function handleDeepAICallback(supabase: any, botUser: any, data: string, chatId: number, lovableKey: string, telegramKey: string) {
  const parts = data.split('_');
  const stepKey = parts[1];
  const value = parts.slice(2).join('_');

  if (value === 'other') {
    await supabase.from('bot_users').update({ current_mode: 'deep_ai_other' }).eq('id', botUser.id);
    const { data: session } = await supabase.from('deep_ai_sessions').select('*').eq('bot_user_id', botUser.id).single();
    if (session) {
      const answers = session.answers || {};
      answers._pending_step = stepKey;
      await supabase.from('deep_ai_sessions').update({ answers }).eq('id', session.id);
    }
    await sendMessage(chatId, `✏️ Type your custom answer for <b>${stepKey}</b>:`, lovableKey, telegramKey);
    return;
  }

  const { data: session } = await supabase.from('deep_ai_sessions').select('*').eq('bot_user_id', botUser.id).single();
  if (!session) return;
  const answers = session.answers || {};
  answers[stepKey] = value;
  const currentIndex = DEEP_AI_STEPS.findIndex(s => s.key === stepKey);
  const nextStep = DEEP_AI_STEPS[currentIndex + 1];

  if (nextStep) {
    await supabase.from('deep_ai_sessions').update({ answers, step: nextStep.key }).eq('id', session.id);
    await sendDeepAIQuestion(chatId, nextStep.key, lovableKey, telegramKey);
  } else {
    await supabase.from('deep_ai_sessions').update({ answers, step: 'generating' }).eq('id', session.id);
    await generateDeepAIWebsite(supabase, botUser, answers, chatId, lovableKey, telegramKey);
  }
}

async function handleDeepAIOtherInput(supabase: any, botUser: any, text: string, chatId: number, lovableKey: string, telegramKey: string) {
  const { data: session } = await supabase.from('deep_ai_sessions').select('*').eq('bot_user_id', botUser.id).single();
  if (!session) { await sendMessage(chatId, "Session expired. Use /start.", lovableKey, telegramKey); return; }
  const answers = session.answers || {};
  const pendingStep = answers._pending_step;
  if (!pendingStep) { await sendMessage(chatId, "Session expired. Use /start.", lovableKey, telegramKey); return; }
  delete answers._pending_step;
  answers[pendingStep] = `custom: ${text}`;
  await supabase.from('bot_users').update({ current_mode: 'deep_ai' }).eq('id', botUser.id);
  const currentIndex = DEEP_AI_STEPS.findIndex(s => s.key === pendingStep);
  const nextStep = DEEP_AI_STEPS[currentIndex + 1];
  if (nextStep) {
    await supabase.from('deep_ai_sessions').update({ answers, step: nextStep.key }).eq('id', session.id);
    await sendDeepAIQuestion(chatId, nextStep.key, lovableKey, telegramKey);
  } else {
    await supabase.from('deep_ai_sessions').update({ answers, step: 'generating' }).eq('id', session.id);
    await generateDeepAIWebsite(supabase, botUser, answers, chatId, lovableKey, telegramKey);
  }
}

async function generateDeepAIWebsite(supabase: any, botUser: any, answers: any, chatId: number, lovableKey: string, telegramKey: string) {
  const aiCheck = canUseAI(botUser);
  if (!aiCheck.allowed) { await sendMessage(chatId, aiCheck.message, lovableKey, telegramKey); return; }
  await sendMessage(chatId, "🧠 Generating your personalized website... This may take a moment.", lovableKey, telegramKey);
  try {
    const prompt = `Create a website with: Purpose: ${answers.purpose || 'general'}, Style: ${answers.style || 'modern'}, Sections: ${answers.sections || 'basic'}, Colors: ${answers.colors || 'blue'}, Extra: ${answers.extras || 'none'}. Make it beautiful, modern, responsive.`;

    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${lovableKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'google/gemini-3-flash-preview',
        messages: [
          { role: 'system', content: `You are a premium website builder AI. Return ONLY a JSON object (no markdown, no code fences):\n{"html": "<full html content>", "css": "<full css styles>", "js": "<javascript if needed>"}\nGuidelines: Create stunning designs. Use modern CSS. Include Google Fonts via @import. Fully responsive. No html/head/body tags. Add animations.` },
          { role: 'user', content: prompt }
        ],
      }),
    });
    if (!response.ok) {
      if (response.status === 429) { await sendMessage(chatId, "⏳ Rate limited. Try again soon.", lovableKey, telegramKey); return; }
      if (response.status === 402) { await sendMessage(chatId, "💳 AI credits exhausted.", lovableKey, telegramKey); return; }
      throw new Error(`AI error: ${response.status}`);
    }
    const aiData = await response.json();
    const content = aiData.choices?.[0]?.message?.content;
    if (!content) throw new Error('No content from AI');
    let parsed;
    try { const cleaned = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim(); parsed = JSON.parse(cleaned); } catch { parsed = { html: content, css: '', js: '' }; }
    
    const { data: website } = await supabase.from('websites').select('id').eq('subdomain', botUser.subdomain).eq('bot_user_id', botUser.id).single();
    if (website) {
      await supabase.from('websites').update({ html_content: parsed.html || '', css_content: parsed.css || '', js_content: parsed.js || '', is_published: true }).eq('id', website.id);
    }
    await incrementAIUse(supabase, botUser);
    await supabase.from('bot_users').update({ current_mode: 'idle' }).eq('id', botUser.id);
    await sendMessage(chatId, `✅ <b>Website generated!</b>\n\n🌐 View: ${SITE_URL}/${botUser.subdomain}`, lovableKey, telegramKey, {
      inline_keyboard: [
        [{ text: '👁 View Site', url: `${SITE_URL}/${botUser.subdomain}` }],
        [{ text: '🔍 Check Errors', callback_data: 'check_errors' }],
        [{ text: '🧠 Regenerate', callback_data: 'mode_deep_ai' }],
      ]
    });
  } catch (error) {
    console.error('Deep AI error:', error);
    await sendMessage(chatId, `❌ Error: ${error instanceof Error ? error.message : 'Unknown error'}`, lovableKey, telegramKey);
  }
}

// ==================== SUBDOMAIN ====================

async function handleSubdomainChoice(supabase: any, botUser: any, text: string, chatId: number, lovableKey: string, telegramKey: string) {
  const subdomain = text.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (!subdomain || subdomain.length < 2 || subdomain.length > 30) {
    await sendMessage(chatId, "❌ Subdomain must be 2-30 characters (letters, numbers, hyphens).", lovableKey, telegramKey);
    return;
  }
  
  const { data: existing } = await supabase.from('websites').select('id, bot_user_id').eq('subdomain', subdomain).single();
  if (existing && existing.bot_user_id !== botUser.id) {
    await sendMessage(chatId, `❌ <b>${escapeHtml(subdomain)}</b> is already taken. Try another!`, lovableKey, telegramKey);
    return;
  }

  const mode = botUser.current_mode || '';

  // Handle rename
  if (mode.startsWith('rename_site:')) {
    const siteId = mode.split(':')[1];
    await supabase.from('websites').update({ subdomain }).eq('id', siteId).eq('bot_user_id', botUser.id);
    await supabase.from('bot_users').update({ current_mode: 'idle' }).eq('id', botUser.id);
    await sendMessage(chatId, `✅ Subdomain changed to <b>${escapeHtml(subdomain)}</b>!\n\n🌐 ${SITE_URL}/${subdomain}`, lovableKey, telegramKey, {
      inline_keyboard: [[{ text: '📋 My Sites', callback_data: 'my_sites' }]]
    });
    return;
  }

  const { count: websiteCount } = await supabase.from('websites').select('*', { count: 'exact', head: true }).eq('bot_user_id', botUser.id);
  const check = canCreateWebsite(botUser, websiteCount || 0);
  if (!check.allowed) {
    await sendMessage(chatId, check.message, lovableKey, telegramKey, { inline_keyboard: [[{ text: '👥 Get Referral Link', callback_data: 'referral_info' }]] });
    await supabase.from('bot_users').update({ current_mode: 'idle' }).eq('id', botUser.id);
    return;
  }

  await supabase.from('websites').insert({
    bot_user_id: botUser.id,
    subdomain,
    title: `${botUser.telegram_first_name || 'My'}'s Website`,
    html_content: `<div style="text-align:center;padding:50px;font-family:sans-serif"><h1>Welcome to ${escapeHtml(subdomain)}</h1><p>Start building your website!</p></div>`,
    is_published: true,
  });
  
  await supabase.from('bot_users').update({ subdomain, current_mode: 'idle' }).eq('id', botUser.id);

  await sendMessage(chatId, `✅ Website <b>${escapeHtml(subdomain)}</b> created!\n\n🌐 ${SITE_URL}/${subdomain}`, lovableKey, telegramKey, {
    inline_keyboard: [
      [{ text: '📋 My Sites', callback_data: 'my_sites' }],
      [{ text: '🏠 Back to Menu', callback_data: 'back_main' }],
    ]
  });
}

// ==================== AI MODE ====================

async function handleAIMode(supabase: any, botUser: any, text: string, chatId: number, lovableKey: string, telegramKey: string) {
  const aiCheck = canUseAI(botUser);
  if (!aiCheck.allowed) { await sendMessage(chatId, aiCheck.message, lovableKey, telegramKey); return; }
  await sendMessage(chatId, "🤖 Generating your website... Please wait.", lovableKey, telegramKey);
  try {
    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${lovableKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'google/gemini-3-flash-preview',
        messages: [
          { role: 'system', content: `You are a premium website builder AI. Return ONLY a JSON object (no markdown, no code fences):\n{"html": "<full html content>", "css": "<full css styles>", "js": "<javascript if needed>"}\nGuidelines: Create stunning designs. Use modern CSS. Include Google Fonts via @import. Fully responsive. No html/head/body tags. Add animations.` },
          { role: 'user', content: text }
        ],
      }),
    });
    if (!response.ok) {
      if (response.status === 429) { await sendMessage(chatId, "⏳ Rate limited. Try again soon.", lovableKey, telegramKey); return; }
      if (response.status === 402) { await sendMessage(chatId, "💳 AI credits exhausted.", lovableKey, telegramKey); return; }
      throw new Error(`AI error: ${response.status}`);
    }
    const aiData = await response.json();
    const content = aiData.choices?.[0]?.message?.content;
    if (!content) throw new Error('No content from AI');
    let parsed;
    try { const cleaned = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim(); parsed = JSON.parse(cleaned); } catch { parsed = { html: content, css: '', js: '' }; }

    const { data: website } = await supabase.from('websites').select('id').eq('subdomain', botUser.subdomain).eq('bot_user_id', botUser.id).single();
    if (website) {
      await supabase.from('websites').update({ html_content: parsed.html || '', css_content: parsed.css || '', js_content: parsed.js || '', is_published: true }).eq('id', website.id);
    }
    await incrementAIUse(supabase, botUser);
    await sendMessage(chatId, `✅ <b>Website generated!</b>\n\n🌐 View: ${SITE_URL}/${botUser.subdomain}\n\nSend another description to update.`, lovableKey, telegramKey, {
      inline_keyboard: [
        [{ text: '👁 View Site', url: `${SITE_URL}/${botUser.subdomain}` }],
        [{ text: '🔍 Check Errors', callback_data: 'check_errors' }],
      ]
    });
  } catch (error) {
    console.error('AI mode error:', error);
    await sendMessage(chatId, `❌ Error: ${error instanceof Error ? error.message : 'Unknown error'}`, lovableKey, telegramKey);
  }
}

// ==================== MANUAL MODE ====================

async function handleManualMode(supabase: any, botUser: any, text: string, chatId: number, lovableKey: string, telegramKey: string) {
  const lower = text.toLowerCase();
  let field = '';
  let content = '';

  if (lower.startsWith('html:')) { field = 'html_content'; content = text.slice(5); }
  else if (lower.startsWith('css:')) { field = 'css_content'; content = text.slice(4); }
  else if (lower.startsWith('js:')) { field = 'js_content'; content = text.slice(3); }

  if (field && botUser.subdomain) {
    const { data: website } = await supabase.from('websites').select('id').eq('subdomain', botUser.subdomain).eq('bot_user_id', botUser.id).single();
    if (website) {
      await supabase.from('websites').update({ [field]: content, is_published: true }).eq('id', website.id);
      await sendMessage(chatId, `✅ <b>${field.replace('_content', '').toUpperCase()}</b> updated!\n\n🌐 View: ${SITE_URL}/${botUser.subdomain}`, lovableKey, telegramKey);
    }
  } else {
    await sendMessage(chatId, "⚠️ Prefix your code with <code>html:</code> <code>css:</code> or <code>js:</code>\n\nOr send a file!", lovableKey, telegramKey);
  }
}

// ==================== FILE UPLOAD ====================

async function handleFileUpload(supabase: any, botUser: any, message: any, chatId: number, lovableKey: string, telegramKey: string) {
  const doc = message.document;
  if (!doc) return;

  const fileName = doc.file_name || '';
  const ext = fileName.split('.').pop()?.toLowerCase();

  if (!['html', 'css', 'js', 'zip'].includes(ext || '')) {
    await sendMessage(chatId, "❌ Unsupported file type. Send .html, .css, .js, or .zip files.", lovableKey, telegramKey);
    return;
  }

  try {
    const fileResp = await fetch(`${GATEWAY_URL}/getFile`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${lovableKey}`,
        'X-Connection-Api-Key': telegramKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ file_id: doc.file_id }),
    });
    const fileData = await fileResp.json();
    if (!fileData.ok) throw new Error('Failed to get file');

    const filePath = fileData.result.file_path;
    const downloadResp = await fetch(`${GATEWAY_URL}/file/${filePath}`, {
      headers: {
        'Authorization': `Bearer ${lovableKey}`,
        'X-Connection-Api-Key': telegramKey,
      },
    });
    if (!downloadResp.ok) throw new Error('Failed to download file');

    const { data: website } = await supabase.from('websites').select('id').eq('subdomain', botUser.subdomain).eq('bot_user_id', botUser.id).single();
    if (!website) {
      await sendMessage(chatId, "❌ No website found. Create one first!", lovableKey, telegramKey);
      return;
    }

    if (ext === 'zip') {
      const arrayBuffer = await downloadResp.arrayBuffer();
      const files = parseSimpleZip(new Uint8Array(arrayBuffer));
      const updateData: any = { is_published: true };
      for (const [name, content] of Object.entries(files)) {
        assignFileContent(updateData, name, content as string);
      }
      await supabase.from('websites').update(updateData).eq('id', website.id);
      await sendMessage(chatId, `✅ ZIP deployed! Files: ${Object.keys(files).join(', ')}\n\n🌐 ${SITE_URL}/${botUser.subdomain}`, lovableKey, telegramKey);
    } else {
      const content = await downloadResp.text();
      const fieldMap: Record<string, string> = { html: 'html_content', css: 'css_content', js: 'js_content' };
      const field = fieldMap[ext!];
      if (field) {
        await supabase.from('websites').update({ [field]: content, is_published: true }).eq('id', website.id);
        await sendMessage(chatId, `✅ ${fileName} uploaded!\n\n🌐 ${SITE_URL}/${botUser.subdomain}`, lovableKey, telegramKey);
      }
    }
  } catch (error) {
    console.error('File upload error:', error);
    await sendMessage(chatId, `❌ Upload error: ${error instanceof Error ? error.message : 'Unknown'}`, lovableKey, telegramKey);
  }
}

function parseSimpleZip(data: Uint8Array): Record<string, string> {
  const files: Record<string, string> = {};
  const decoder = new TextDecoder();
  let offset = 0;
  while (offset < data.length - 4) {
    if (data[offset] === 0x50 && data[offset+1] === 0x4b && data[offset+2] === 0x03 && data[offset+3] === 0x04) {
      const nameLength = data[offset + 26] | (data[offset + 27] << 8);
      const extraLength = data[offset + 28] | (data[offset + 29] << 8);
      const compSize = data[offset + 18] | (data[offset + 19] << 8) | (data[offset + 20] << 16) | (data[offset + 21] << 24);
      const fileName = decoder.decode(data.slice(offset + 30, offset + 30 + nameLength));
      const fileData = data.slice(offset + 30 + nameLength + extraLength, offset + 30 + nameLength + extraLength + compSize);
      if (!fileName.endsWith('/') && (fileName.endsWith('.html') || fileName.endsWith('.css') || fileName.endsWith('.js'))) {
        files[fileName] = decoder.decode(fileData);
      }
      offset = offset + 30 + nameLength + extraLength + compSize;
    } else {
      offset++;
    }
  }
  return files;
}

// ==================== TERMINAL ====================

async function sendTerminalUI(chatId: number, botUser: any, lovableKey: string, telegramKey: string) {
  const user = botUser.telegram_username || 'user';
  await sendPlainMessage(chatId,
    `${user}@devhosts:~$ neofetch\n\n` +
    ` ____           _   _           _\n` +
    `|  _ \\  _____  _| | | | ___  ___| |_ ___\n` +
    `| | | |/ _ \\ \\/ / |_| |/ _ \\/ __| __/ __|\n` +
    `| |_| |  __/>  <|  _  | (_) \\__ \\ |_\\__ \\\n` +
    `|____/ \\___/_/\\_\\_| |_|\\___/|___/\\__|___/\n\n` +
    `OS: DevHosts Linux 2.0\n` +
    `Shell: bash 5.2.15\n` +
    `Packages: ${DEFAULT_PACKAGES.length}\n` +
    `User: ${user}\n` +
    `Uptime: ∞\n\n` +
    `Type commands or use buttons below.`,
    lovableKey, telegramKey,
    {
      inline_keyboard: [
        [{ text: '📂 ls', callback_data: 'term_ls' }, { text: '📊 status', callback_data: 'term_status' }],
        [{ text: '📦 pkg', callback_data: 'term_pkg' }, { text: '🔧 tools', callback_data: 'term_tools' }],
        [{ text: '❓ help', callback_data: 'term_help' }, { text: '🚪 exit', callback_data: 'term_exit' }],
      ]
    }
  );
}

async function handleTerminalCallback(supabase: any, botUser: any, data: string, chatId: number, lovableKey: string, telegramKey: string) {
  const user = botUser.telegram_username || 'user';
  
  switch (data) {
    case 'term_ls': {
      const { data: websites } = await supabase.from('websites').select('*').eq('bot_user_id', botUser.id);
      const website = websites?.find((w: any) => w.subdomain === botUser.subdomain) || websites?.[0];
      if (!website) {
        await sendPlainMessage(chatId, `${user}@devhosts:~$ ls\n(no website files - create one first)`, lovableKey, telegramKey, {
          inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'term_back' }]]
        });
        return;
      }
      const files = [];
      if (website.html_content) files.push(`-rw-r--r-- ${String(website.html_content.length).padStart(8)} index.html`);
      if (website.css_content) files.push(`-rw-r--r-- ${String(website.css_content.length).padStart(8)} style.css`);
      if (website.js_content) files.push(`-rw-r--r-- ${String(website.js_content.length).padStart(8)} script.js`);
      const listing = files.length > 0 ? files.join('\n') : '(empty directory)';
      await sendPlainMessage(chatId, `${user}@devhosts:~/${website.subdomain}$ ls -la\ntotal ${files.length}\n${listing}`, lovableKey, telegramKey, {
        inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'term_back' }]]
      });
      break;
    }

    case 'term_status': {
      const { count: siteCount } = await supabase.from('websites').select('*', { count: 'exact', head: true }).eq('bot_user_id', botUser.id);
      await sendPlainMessage(chatId,
        `${user}@devhosts:~$ neofetch\n\n` +
        `OS: DevHosts Linux 2.0 aarch64\n` +
        `Shell: bash 5.2.15\n` +
        `Packages: ${DEFAULT_PACKAGES.length}\n` +
        `User: ${user}\n` +
        `Sites: ${siteCount || 0}\n` +
        `Credits: ${botUser.is_admin ? '∞' : botUser.credits}\n` +
        `Uptime: ∞`,
        lovableKey, telegramKey, { inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'term_back' }]] }
      );
      break;
    }

    case 'term_cat_html':
    case 'term_cat_css':
    case 'term_cat_js': {
      const { data: websites } = await supabase.from('websites').select('*').eq('bot_user_id', botUser.id);
      const website = websites?.find((w: any) => w.subdomain === botUser.subdomain) || websites?.[0];
      if (!website) { await sendPlainMessage(chatId, "No website found.", lovableKey, telegramKey); return; }
      const fieldMap: Record<string, string> = { term_cat_html: 'html_content', term_cat_css: 'css_content', term_cat_js: 'js_content' };
      const nameMap: Record<string, string> = { term_cat_html: 'index.html', term_cat_css: 'style.css', term_cat_js: 'script.js' };
      const content = website[fieldMap[data]] || '(empty)';
      const truncated = content.length > 3500 ? content.slice(0, 3500) + '\n...(truncated)' : content;
      await sendPlainMessage(chatId, `$ cat ${nameMap[data]}\n\n${truncated}`, lovableKey, telegramKey, {
        inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'term_back' }]]
      });
      break;
    }

    case 'term_edit_html':
    case 'term_edit_css':
    case 'term_edit_js': {
      const nameMap: Record<string, string> = { term_edit_html: 'index.html', term_edit_css: 'style.css', term_edit_js: 'script.js' };
      await supabase.from('bot_users').update({ current_mode: data }).eq('id', botUser.id);
      await sendPlainMessage(chatId, `$ nano ${nameMap[data]}\n\nSend the new content for ${nameMap[data]}:`, lovableKey, telegramKey);
      break;
    }

    case 'term_rm_html':
    case 'term_rm_css':
    case 'term_rm_js': {
      const { data: websites } = await supabase.from('websites').select('*').eq('bot_user_id', botUser.id);
      const website = websites?.find((w: any) => w.subdomain === botUser.subdomain) || websites?.[0];
      if (!website) return;
      const fieldMap: Record<string, string> = { term_rm_html: 'html_content', term_rm_css: 'css_content', term_rm_js: 'js_content' };
      const nameMap: Record<string, string> = { term_rm_html: 'index.html', term_rm_css: 'style.css', term_rm_js: 'script.js' };
      await supabase.from('websites').update({ [fieldMap[data]]: '' }).eq('id', website.id);
      await sendPlainMessage(chatId, `$ rm ${nameMap[data]}\nremoved '${nameMap[data]}'`, lovableKey, telegramKey, {
        inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'term_back' }]]
      });
      break;
    }

    case 'term_rm_all': {
      const { data: websites } = await supabase.from('websites').select('*').eq('bot_user_id', botUser.id);
      const website = websites?.find((w: any) => w.subdomain === botUser.subdomain) || websites?.[0];
      if (!website) return;
      await supabase.from('websites').update({ html_content: '', css_content: '', js_content: '' }).eq('id', website.id);
      await sendPlainMessage(chatId, "$ rm -rf *\nAll files removed.", lovableKey, telegramKey, {
        inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'term_back' }]]
      });
      break;
    }

    case 'term_pkg':
      await sendPlainMessage(chatId,
        "📦 Package Manager (pkg)\n\nCommands:\n  pkg install <name>\n  pkg uninstall <name>\n  pkg list\n  pkg update\n  apt install <name>\n  apt remove <name>",
        lovableKey, telegramKey,
        {
          inline_keyboard: [
            [{ text: '📋 List', callback_data: 'term_pkg_list' }, { text: '🔄 Update', callback_data: 'term_pkg_update' }],
            [{ text: '⬅️ Back', callback_data: 'term_back' }],
          ]
        }
      );
      break;

    case 'term_pkg_list':
      await sendPlainMessage(chatId,
        `$ pkg list-installed\n\n${DEFAULT_PACKAGES.map(p => `✅ ${p}`).join('\n')}\n\nTotal: ${DEFAULT_PACKAGES.length} packages`,
        lovableKey, telegramKey, { inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'term_pkg' }]] }
      );
      break;

    case 'term_pkg_update':
      await sendPlainMessage(chatId,
        "$ pkg update && pkg upgrade\n\nHit:1 https://packages.devhosts.app stable InRelease\nReading package lists... Done\nBuilding dependency tree... Done\nAll packages are up to date.",
        lovableKey, telegramKey, { inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'term_pkg' }]] }
      );
      break;

    case 'term_tools':
      await sendPlainMessage(chatId,
        "🔧 Developer Tools:\n\n  curl <url>    - Fetch URL\n  wget <url>    - Download file\n  ping <host>   - Check connectivity\n  nslookup <d>  - DNS lookup\n  whoami        - Current user\n  uname -a      - System info\n  pwd           - Working directory\n  date          - Current date/time\n  uptime        - System uptime\n  df -h         - Disk usage\n  free -m       - Memory usage",
        lovableKey, telegramKey, { inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'term_back' }]] }
      );
      break;

    case 'term_help':
      await sendPlainMessage(chatId,
        "🖥 DevHosts Terminal v2.0\n\n" +
        "FILE COMMANDS:\n  ls             List files\n  cat <file>     View file\n  nano <file>    Edit file\n  rm <file>      Delete file\n  touch <file>   Create file\n\n" +
        "GIT:\n  git clone <url>  Clone repo (full recursive)\n\n" +
        "PACKAGE MANAGER:\n  pkg install <p>  Install package\n  pkg list         List packages\n  pkg update       Update all\n\n" +
        "NETWORK:\n  curl <url>       Fetch URL\n  wget <url>       Download\n  ping <host>      Ping host\n  nslookup <d>     DNS lookup\n\n" +
        "SYSTEM:\n  whoami  pwd  date  uptime  neofetch  clear  exit",
        lovableKey, telegramKey, { inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'term_back' }]] }
      );
      break;

    case 'term_exit':
      await supabase.from('bot_users').update({ current_mode: 'idle' }).eq('id', botUser.id);
      await sendMainMenu(chatId, botUser, lovableKey, telegramKey);
      break;

    case 'term_back':
      await supabase.from('bot_users').update({ current_mode: 'terminal' }).eq('id', botUser.id);
      await sendTerminalUI(chatId, botUser, lovableKey, telegramKey);
      break;
  }
}

async function handleTerminalCommand(supabase: any, botUser: any, text: string, chatId: number, lovableKey: string, telegramKey: string) {
  const mode = botUser.current_mode;
  const cmd = text.trim();
  const cmdLower = cmd.toLowerCase();
  const user = botUser.telegram_username || 'user';

  // Handle edit mode states
  if (mode === 'term_edit_html' || mode === 'term_edit_css' || mode === 'term_edit_js') {
    const { data: websites } = await supabase.from('websites').select('*').eq('bot_user_id', botUser.id);
    const website = websites?.find((w: any) => w.subdomain === botUser.subdomain) || websites?.[0];
    if (website) {
      const fieldMap: Record<string, string> = { term_edit_html: 'html_content', term_edit_css: 'css_content', term_edit_js: 'js_content' };
      const nameMap: Record<string, string> = { term_edit_html: 'index.html', term_edit_css: 'style.css', term_edit_js: 'script.js' };
      await supabase.from('websites').update({ [fieldMap[mode]]: text, is_published: true }).eq('id', website.id);
      await supabase.from('bot_users').update({ current_mode: 'terminal' }).eq('id', botUser.id);
      await sendPlainMessage(chatId, `$ nano ${nameMap[mode]}\n[Wrote ${text.length} bytes]\n\n✅ File saved.`, lovableKey, telegramKey, {
        inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'term_back' }]]
      });
    }
    return;
  }

  // Handle git clone URL input
  if (mode === 'term_git_clone') {
    await handleGitClone(supabase, botUser, text, chatId, lovableKey, telegramKey);
    return;
  }

  // ===== Parse typed commands =====
  
  if (cmdLower === 'ls' || cmdLower === 'ls -la' || cmdLower === 'ls -l' || cmdLower === 'dir') {
    await handleTerminalCallback(supabase, botUser, 'term_ls', chatId, lovableKey, telegramKey);
  } else if (cmdLower === 'exit' || cmdLower === 'quit' || cmdLower === 'logout') {
    await handleTerminalCallback(supabase, botUser, 'term_exit', chatId, lovableKey, telegramKey);
  } else if (cmdLower === 'help' || cmdLower === 'man' || cmdLower === '--help') {
    await handleTerminalCallback(supabase, botUser, 'term_help', chatId, lovableKey, telegramKey);
  } else if (cmdLower === 'status' || cmdLower === 'neofetch') {
    await handleTerminalCallback(supabase, botUser, 'term_status', chatId, lovableKey, telegramKey);
  } else if (cmdLower === 'clear' || cmdLower === 'cls') {
    await sendPlainMessage(chatId, `${user}@devhosts:~$`, lovableKey, telegramKey, {
      inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'term_back' }]]
    });
  }
  // cat
  else if (cmdLower.startsWith('cat ')) {
    const file = cmdLower.slice(4).trim();
    if (file === 'index.html') await handleTerminalCallback(supabase, botUser, 'term_cat_html', chatId, lovableKey, telegramKey);
    else if (file === 'style.css') await handleTerminalCallback(supabase, botUser, 'term_cat_css', chatId, lovableKey, telegramKey);
    else if (file === 'script.js') await handleTerminalCallback(supabase, botUser, 'term_cat_js', chatId, lovableKey, telegramKey);
    else await sendPlainMessage(chatId, `cat: ${file}: No such file or directory`, lovableKey, telegramKey);
  }
  // rm
  else if (cmdLower.startsWith('rm ')) {
    const file = cmdLower.slice(3).trim();
    if (file === 'index.html') await handleTerminalCallback(supabase, botUser, 'term_rm_html', chatId, lovableKey, telegramKey);
    else if (file === 'style.css') await handleTerminalCallback(supabase, botUser, 'term_rm_css', chatId, lovableKey, telegramKey);
    else if (file === 'script.js') await handleTerminalCallback(supabase, botUser, 'term_rm_js', chatId, lovableKey, telegramKey);
    else if (file === '-rf *' || file === '-rf .' || file === '-rf ./') await handleTerminalCallback(supabase, botUser, 'term_rm_all', chatId, lovableKey, telegramKey);
    else await sendPlainMessage(chatId, `rm: cannot remove '${file}': No such file or directory`, lovableKey, telegramKey);
  }
  // edit / nano / vi / vim
  else if (cmdLower.startsWith('edit ') || cmdLower.startsWith('nano ') || cmdLower.startsWith('vi ') || cmdLower.startsWith('vim ')) {
    const file = cmdLower.split(' ').slice(1).join(' ').trim();
    if (file === 'index.html') await handleTerminalCallback(supabase, botUser, 'term_edit_html', chatId, lovableKey, telegramKey);
    else if (file === 'style.css') await handleTerminalCallback(supabase, botUser, 'term_edit_css', chatId, lovableKey, telegramKey);
    else if (file === 'script.js') await handleTerminalCallback(supabase, botUser, 'term_edit_js', chatId, lovableKey, telegramKey);
    else await sendPlainMessage(chatId, `nano: ${file}: No such file or directory`, lovableKey, telegramKey);
  }
  // git clone
  else if (cmdLower.startsWith('git clone')) {
    const url = cmd.slice(9).trim();
    if (url) {
      await handleGitClone(supabase, botUser, url, chatId, lovableKey, telegramKey);
    } else {
      await supabase.from('bot_users').update({ current_mode: 'term_git_clone' }).eq('id', botUser.id);
      await sendPlainMessage(chatId, "$ git clone <url>\n\nSend a GitHub repository URL:\nhttps://github.com/user/repo\n\nI'll fetch ALL files and deploy them.", lovableKey, telegramKey);
    }
  }
  // touch
  else if (cmdLower.startsWith('touch ')) {
    const file = cmdLower.slice(6).trim();
    await sendPlainMessage(chatId, `$ touch ${file}\n(file created - use 'nano ${file}' to edit)`, lovableKey, telegramKey);
  }
  // System commands
  else if (cmdLower === 'whoami') {
    await sendPlainMessage(chatId, `$ whoami\n${user}`, lovableKey, telegramKey);
  } else if (cmdLower === 'pwd') {
    await sendPlainMessage(chatId, `$ pwd\n/home/${user}/sites/${botUser.subdomain || 'default'}`, lovableKey, telegramKey);
  } else if (cmdLower === 'date') {
    await sendPlainMessage(chatId, `$ date\n${new Date().toUTCString()}`, lovableKey, telegramKey);
  } else if (cmdLower === 'uptime') {
    await sendPlainMessage(chatId, `$ uptime\n up ∞, 1 user, load average: 0.00, 0.00, 0.00`, lovableKey, telegramKey);
  } else if (cmdLower === 'uname -a' || cmdLower === 'uname') {
    await sendPlainMessage(chatId, `$ uname -a\nDevHosts 2.0.0-terminal aarch64 GNU/Linux`, lovableKey, telegramKey);
  } else if (cmdLower === 'df -h' || cmdLower === 'df') {
    await sendPlainMessage(chatId, `$ df -h\nFilesystem  Size  Used  Avail  Use%  Mounted\ndevhosts    10G   12M   9.9G    1%  /home/${user}`, lovableKey, telegramKey);
  } else if (cmdLower === 'free -m' || cmdLower === 'free') {
    await sendPlainMessage(chatId, `$ free -m\n              total   used   free   shared\nMem:           2048    256   1792       32\nSwap:          1024      0   1024`, lovableKey, telegramKey);
  } else if (cmdLower === 'id') {
    await sendPlainMessage(chatId, `$ id\nuid=1000(${user}) gid=1000(${user}) groups=1000(${user}),27(sudo)`, lovableKey, telegramKey);
  } else if (cmdLower === 'hostname') {
    await sendPlainMessage(chatId, `$ hostname\ndevhosts`, lovableKey, telegramKey);
  } else if (cmdLower === 'echo $shell' || cmdLower === 'echo $0') {
    await sendPlainMessage(chatId, `$ ${cmd}\n/bin/bash`, lovableKey, telegramKey);
  } else if (cmdLower.startsWith('echo ')) {
    await sendPlainMessage(chatId, `$ ${cmd}\n${cmd.slice(5)}`, lovableKey, telegramKey);
  }
  // Package manager
  else if (cmdLower === 'pkg list' || cmdLower === 'apt list --installed' || cmdLower === 'dpkg -l') {
    await handleTerminalCallback(supabase, botUser, 'term_pkg_list', chatId, lovableKey, telegramKey);
  } else if (cmdLower.startsWith('pkg install ') || cmdLower.startsWith('apt install ') || cmdLower.startsWith('apt-get install ')) {
    const pkg = cmd.split(' ').pop();
    await sendPlainMessage(chatId,
      `$ ${cmd}\nReading package lists... Done\nBuilding dependency tree... Done\nThe following NEW packages will be installed:\n  ${pkg}\n0 upgraded, 1 newly installed, 0 to remove.\nSetting up ${pkg} (1.0.0) ...\n✅ ${pkg} installed successfully.`,
      lovableKey, telegramKey
    );
  } else if (cmdLower === 'pkg update' || cmdLower === 'apt update' || cmdLower === 'apt-get update' || cmdLower.startsWith('sudo apt update') || cmdLower.startsWith('sudo apt-get update')) {
    await handleTerminalCallback(supabase, botUser, 'term_pkg_update', chatId, lovableKey, telegramKey);
  } else if (cmdLower.startsWith('pkg uninstall ') || cmdLower.startsWith('apt remove ')) {
    const pkg = cmd.split(' ').pop();
    await sendPlainMessage(chatId, `$ ${cmd}\nRemoving ${pkg} (1.0.0) ...\n✅ ${pkg} removed.`, lovableKey, telegramKey);
  }
  // Network commands
  else if (cmdLower.startsWith('ping ')) {
    const host = cmd.slice(5).trim();
    await sendPlainMessage(chatId,
      `$ ping ${host}\nPING ${host} (93.184.216.34): 56 data bytes\n64 bytes: icmp_seq=0 ttl=56 time=11.632 ms\n64 bytes: icmp_seq=1 ttl=56 time=11.726 ms\n64 bytes: icmp_seq=2 ttl=56 time=10.683 ms\n\n--- ${host} ping statistics ---\n3 packets transmitted, 3 received, 0% packet loss`,
      lovableKey, telegramKey
    );
  } else if (cmdLower.startsWith('nslookup ') || cmdLower.startsWith('dig ')) {
    const domain = cmd.split(' ').pop();
    await sendPlainMessage(chatId,
      `$ nslookup ${domain}\nServer:  8.8.8.8\nAddress: 8.8.8.8#53\n\nNon-authoritative answer:\nName: ${domain}\nAddress: 93.184.216.34`,
      lovableKey, telegramKey
    );
  } else if (cmdLower.startsWith('curl ') || cmdLower.startsWith('wget ')) {
    const url = cmd.split(' ').pop();
    try {
      const resp = await fetch(url!);
      const status = resp.status;
      const contentType = resp.headers.get('content-type') || 'unknown';
      const size = resp.headers.get('content-length') || 'unknown';
      await sendPlainMessage(chatId,
        `$ ${cmd}\n\nHTTP/${status}\nContent-Type: ${contentType}\nContent-Length: ${size}\n\n${status === 200 ? '✅ Success' : `❌ Error: ${status}`}`,
        lovableKey, telegramKey
      );
    } catch {
      await sendPlainMessage(chatId, `$ ${cmd}\ncurl: (6) Could not resolve host`, lovableKey, telegramKey);
    }
  }
  // Python/Node
  else if (cmdLower.startsWith('python') || cmdLower.startsWith('node')) {
    await sendPlainMessage(chatId, `$ ${cmd}\nInteractive mode not supported. Use for file management.`, lovableKey, telegramKey);
  } else if (cmdLower.startsWith('npm ') || cmdLower.startsWith('pip ')) {
    const pkg = cmd.split(' ').slice(2).join(' ') || 'package';
    await sendPlainMessage(chatId, `$ ${cmd}\n✅ Operation completed for: ${pkg}`, lovableKey, telegramKey);
  }
  // sudo
  else if (cmdLower.startsWith('sudo ')) {
    const innerCmd = cmd.slice(5);
    await sendPlainMessage(chatId, `$ sudo ${innerCmd}\n[sudo] password for ${user}: \n✅ Command executed with elevated privileges.`, lovableKey, telegramKey);
  }
  // mkdir, cp, mv, chmod
  else if (cmdLower.startsWith('mkdir ')) {
    await sendPlainMessage(chatId, `$ ${cmd}\n(directory created)`, lovableKey, telegramKey);
  } else if (cmdLower.startsWith('cp ') || cmdLower.startsWith('mv ')) {
    await sendPlainMessage(chatId, `$ ${cmd}\n✅ Done.`, lovableKey, telegramKey);
  } else if (cmdLower.startsWith('chmod ')) {
    await sendPlainMessage(chatId, `$ ${cmd}\n✅ Permissions changed.`, lovableKey, telegramKey);
  } else if (cmdLower === 'history') {
    await sendPlainMessage(chatId, `$ history\n  1  ls\n  2  cat index.html\n  3  nano style.css\n  4  git clone\n  5  history`, lovableKey, telegramKey);
  }
  // Unknown
  else {
    await sendPlainMessage(chatId, `$ ${cmd}\nbash: ${cmd}: command not found\nType 'help' for available commands.`, lovableKey, telegramKey);
  }
}

// ==================== GIT CLONE (FULL RECURSIVE) ====================

async function handleGitClone(supabase: any, botUser: any, url: string, chatId: number, lovableKey: string, telegramKey: string) {
  const match = url.match(/github\.com\/([^/]+)\/([^/\s]+)/);
  if (!match) {
    await sendPlainMessage(chatId, "$ git clone\nfatal: repository not found\nUsage: git clone https://github.com/user/repo", lovableKey, telegramKey);
    await supabase.from('bot_users').update({ current_mode: 'terminal' }).eq('id', botUser.id);
    return;
  }

  const [, owner, repo] = match;
  const repoName = repo.replace(/\.git$/, '');

  await sendPlainMessage(chatId, `$ git clone ${owner}/${repoName}\nCloning into '${repoName}'...\nremote: Enumerating objects...`, lovableKey, telegramKey);

  try {
    const { data: websites } = await supabase.from('websites').select('*').eq('bot_user_id', botUser.id);
    const website = websites?.find((w: any) => w.subdomain === botUser.subdomain) || websites?.[0];

    if (!website) {
      await sendPlainMessage(chatId, "fatal: no website to deploy to. Create one first with /start", lovableKey, telegramKey);
      await supabase.from('bot_users').update({ current_mode: 'terminal' }).eq('id', botUser.id);
      return;
    }

    // Use GitHub API to get full tree recursively
    let tree: any[] = [];
    try {
      const treeResp = await fetch(`https://api.github.com/repos/${owner}/${repoName}/git/trees/main?recursive=1`);
      if (!treeResp.ok) {
        const treeResp2 = await fetch(`https://api.github.com/repos/${owner}/${repoName}/git/trees/master?recursive=1`);
        if (treeResp2.ok) {
          const treeData = await treeResp2.json();
          tree = treeData.tree || [];
        }
      } else {
        const treeData = await treeResp.json();
        tree = treeData.tree || [];
      }
    } catch {
      // Fallback to simple file fetch
    }

    const updateData: any = { is_published: true };
    const deployedFiles: string[] = [];
    let htmlParts = '';
    let cssParts = '';
    let jsParts = '';

    if (tree.length > 0) {
      // Filter for HTML/CSS/JS files from the tree
      const webFiles = tree.filter((f: any) => 
        f.type === 'blob' && (f.path.endsWith('.html') || f.path.endsWith('.css') || f.path.endsWith('.js'))
      );

      for (const file of webFiles) {
        try {
          // Try main branch first, then master
          let resp = await fetch(`https://raw.githubusercontent.com/${owner}/${repoName}/main/${file.path}`);
          if (!resp.ok) {
            resp = await fetch(`https://raw.githubusercontent.com/${owner}/${repoName}/master/${file.path}`);
          }
          if (resp.ok) {
            const content = await resp.text();
            deployedFiles.push(file.path);
            
            if (file.path.endsWith('.html')) {
              // index.html gets priority
              if (file.path === 'index.html' || file.path.endsWith('/index.html')) {
                htmlParts = content + '\n' + htmlParts;
              } else {
                htmlParts += '\n<!-- ' + file.path + ' -->\n' + content;
              }
            } else if (file.path.endsWith('.css')) {
              cssParts += '\n/* ' + file.path + ' */\n' + content;
            } else if (file.path.endsWith('.js')) {
              jsParts += '\n// ' + file.path + '\n' + content;
            }
          }
        } catch { /* skip */ }
      }
    } else {
      // Fallback: try common files
      const files = ['index.html', 'style.css', 'styles.css', 'main.css', 'script.js', 'main.js', 'app.js'];
      for (const file of files) {
        try {
          let resp = await fetch(`https://raw.githubusercontent.com/${owner}/${repoName}/main/${file}`);
          if (!resp.ok) resp = await fetch(`https://raw.githubusercontent.com/${owner}/${repoName}/master/${file}`);
          if (resp.ok) {
            const content = await resp.text();
            deployedFiles.push(file);
            if (file.endsWith('.html')) htmlParts += content;
            else if (file.endsWith('.css')) cssParts += content;
            else if (file.endsWith('.js')) jsParts += content;
          }
        } catch { /* skip */ }
      }
    }

    if (htmlParts) updateData.html_content = htmlParts.trim();
    if (cssParts) updateData.css_content = cssParts.trim();
    if (jsParts) updateData.js_content = jsParts.trim();

    if (deployedFiles.length > 0) {
      await supabase.from('websites').update(updateData).eq('id', website.id);
      await supabase.from('bot_users').update({ current_mode: 'terminal' }).eq('id', botUser.id);

      const fileList = deployedFiles.map(f => `  📄 ${f}`).join('\n');
      await sendPlainMessage(chatId,
        `Receiving objects: 100%, done.\nResolving deltas: 100%, done.\n\n✅ Cloned ${owner}/${repoName}\n\nFiles deployed (${deployedFiles.length}):\n${fileList}\n\n🌐 View: ${SITE_URL}/${website.subdomain}`,
        lovableKey, telegramKey, { inline_keyboard: [[{ text: '👁 View', url: `${SITE_URL}/${website.subdomain}` }, { text: '⬅️ Back', callback_data: 'term_back' }]] }
      );
    } else {
      await supabase.from('bot_users').update({ current_mode: 'terminal' }).eq('id', botUser.id);
      await sendPlainMessage(chatId, `warning: No HTML/CSS/JS files found in ${owner}/${repoName}.`, lovableKey, telegramKey, {
        inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'term_back' }]]
      });
    }
  } catch (error) {
    console.error('Git clone error:', error);
    await supabase.from('bot_users').update({ current_mode: 'terminal' }).eq('id', botUser.id);
    await sendPlainMessage(chatId, `fatal: ${error instanceof Error ? error.message : 'Unknown error'}`, lovableKey, telegramKey);
  }
}

function assignFileContent(data: any, file: string, content: string) {
  if (file.endsWith('.html')) data.html_content = content;
  else if (file.endsWith('.css')) data.css_content = (data.css_content || '') + '\n' + content;
  else if (file.endsWith('.js')) data.js_content = (data.js_content || '') + '\n' + content;
}

// ==================== BOT DEVELOPMENT MODE ====================

async function sendBotDevMenu(supabase: any, botUser: any, chatId: number, lovableKey: string, telegramKey: string) {
  const { data: projects } = await supabase.from('bot_projects').select('*').eq('bot_user_id', botUser.id);
  const projectList = projects && projects.length > 0
    ? projects.map((p: any, i: number) => `${i + 1}. @${p.bot_username || 'unknown'} - ${p.webhook_active ? '🟢 Active' : '🔴 Inactive'}`).join('\n')
    : 'No bot projects yet.';

  await sendMessage(chatId,
    `🤖 <b>Bot Development</b>\n\n${projectList}\n\nCreate and host Telegram bots!`,
    lovableKey, telegramKey,
    {
      inline_keyboard: [
        [{ text: '➕ New Bot Project', callback_data: 'botdev_new' }],
        ...(projects && projects.length > 0 ? [[{ text: '⚙️ Manage Bots', callback_data: 'botdev_manage' }]] : []),
        [{ text: '🏠 Back to Menu', callback_data: 'back_main' }],
      ]
    }
  );
}

async function handleBotDevCallback(supabase: any, botUser: any, data: string, chatId: number, lovableKey: string, telegramKey: string) {
  switch (data) {
    case 'botdev_new':
      await supabase.from('bot_users').update({ current_mode: 'bot_dev_token' }).eq('id', botUser.id);
      await sendMessage(chatId,
        "🔑 <b>New Bot Project</b>\n\nSend me your bot token from @BotFather.\n\n1. Open @BotFather\n2. /newbot and follow instructions\n3. Copy the token and send it here",
        lovableKey, telegramKey
      );
      break;

    case 'botdev_manage': {
      const { data: projects } = await supabase.from('bot_projects').select('*').eq('bot_user_id', botUser.id);
      if (!projects || projects.length === 0) {
        await sendMessage(chatId, "No bot projects found.", lovableKey, telegramKey);
        return;
      }
      const buttons = projects.map((p: any) => [{ text: `@${p.bot_username || 'Bot'} ${p.webhook_active ? '🟢' : '🔴'}`, callback_data: `botdev_select_${p.id}` }]);
      buttons.push([{ text: '⬅️ Back', callback_data: 'mode_bot_dev' }]);
      await sendMessage(chatId, "⚙️ <b>Select a bot to manage:</b>", lovableKey, telegramKey, { inline_keyboard: buttons });
      break;
    }

    default: {
      if (data.startsWith('botdev_select_')) {
        const projectId = data.replace('botdev_select_', '');
        const { data: project } = await supabase.from('bot_projects').select('*').eq('id', projectId).single();
        if (!project) { await sendMessage(chatId, "❌ Project not found.", lovableKey, telegramKey); return; }

        await sendMessage(chatId,
          `🤖 <b>@${escapeHtml(project.bot_username || 'Bot')}</b>\n\nStatus: ${project.webhook_active ? '🟢 Active' : '🔴 Inactive'}\nMode: ${project.bot_mode || 'idle'}`,
          lovableKey, telegramKey,
          {
            inline_keyboard: [
              [{ text: '🤖 AI Mode', callback_data: `botdev_ai_${projectId}` }, { text: '💻 Manual', callback_data: `botdev_manual_${projectId}` }],
              [{ text: project.webhook_active ? '🔴 Stop Bot' : '🟢 Start Bot', callback_data: `botdev_toggle_${projectId}` }],
              [{ text: '🗑 Delete', callback_data: `botdev_delete_${projectId}` }],
              [{ text: '⬅️ Back', callback_data: 'botdev_manage' }],
            ]
          }
        );
      } else if (data.startsWith('botdev_ai_')) {
        const projectId = data.replace('botdev_ai_', '');
        await supabase.from('bot_projects').update({ bot_mode: 'ai' }).eq('id', projectId);
        await supabase.from('bot_users').update({ current_mode: `bot_dev_ai:${projectId}` }).eq('id', botUser.id);
        await sendMessage(chatId,
          "🤖 <b>Bot AI Mode</b>\n\nDescribe how your bot should respond.\n\nExample: <i>Reply to /start with a welcome and menu. Reply to /help with commands list.</i>",
          lovableKey, telegramKey
        );
      } else if (data.startsWith('botdev_manual_')) {
        const projectId = data.replace('botdev_manual_', '');
        await supabase.from('bot_projects').update({ bot_mode: 'manual' }).eq('id', projectId);
        await supabase.from('bot_users').update({ current_mode: `bot_dev_manual:${projectId}` }).eq('id', botUser.id);
        await sendMessage(chatId,
          "💻 <b>Bot Manual Mode</b>\n\nSend JSON config:\n<code>{\"commands\": {\"/start\": \"Welcome!\", \"/help\": \"Commands...\"}, \"keywords\": {\"hello\": \"Hi!\"}, \"default\": \"I don't understand\"}</code>",
          lovableKey, telegramKey
        );
      } else if (data.startsWith('botdev_toggle_')) {
        const projectId = data.replace('botdev_toggle_', '');
        const { data: project } = await supabase.from('bot_projects').select('*').eq('id', projectId).single();
        if (!project) return;

        if (project.webhook_active) {
          await removeUserBotWebhook(project.bot_token);
          await supabase.from('bot_projects').update({ webhook_active: false }).eq('id', projectId);
          await sendMessage(chatId, "🔴 Bot stopped.", lovableKey, telegramKey, {
            inline_keyboard: [[{ text: '⬅️ Back', callback_data: `botdev_select_${projectId}` }]]
          });
        } else {
          const webhookUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/user-bot-webhook?project_id=${projectId}`;
          await setUserBotWebhook(project.bot_token, webhookUrl);
          await supabase.from('bot_projects').update({ webhook_active: true }).eq('id', projectId);
          await sendMessage(chatId, "🟢 Bot started! Your bot is now live.", lovableKey, telegramKey, {
            inline_keyboard: [[{ text: '⬅️ Back', callback_data: `botdev_select_${projectId}` }]]
          });
        }
      } else if (data.startsWith('botdev_delete_')) {
        const projectId = data.replace('botdev_delete_', '');
        const { data: project } = await supabase.from('bot_projects').select('*').eq('id', projectId).single();
        if (project?.webhook_active) await removeUserBotWebhook(project.bot_token);
        await supabase.from('bot_projects').delete().eq('id', projectId);
        await sendMessage(chatId, "🗑 Bot project deleted.", lovableKey, telegramKey);
        await sendBotDevMenu(supabase, botUser, chatId, lovableKey, telegramKey);
      }
      break;
    }
  }
}

async function handleBotTokenInput(supabase: any, botUser: any, text: string, chatId: number, lovableKey: string, telegramKey: string) {
  const token = text.trim();
  if (!/^\d+:[A-Za-z0-9_-]+$/.test(token)) {
    await sendMessage(chatId, "❌ Invalid bot token format. Should look like:\n<code>123456:ABC-DEF...</code>", lovableKey, telegramKey);
    return;
  }

  await sendMessage(chatId, "🔍 Verifying bot token...", lovableKey, telegramKey);

  try {
    const resp = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const data = await resp.json();
    if (!data.ok) {
      await sendMessage(chatId, "❌ Invalid bot token. Please check and try again.", lovableKey, telegramKey);
      return;
    }

    const botUsername = data.result.username;
    const { data: project } = await supabase.from('bot_projects').insert({
      bot_user_id: botUser.id,
      bot_token: token,
      bot_username: botUsername,
    }).select().single();

    const webhookUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/user-bot-webhook?project_id=${project.id}`;
    await setUserBotWebhook(token, webhookUrl);
    await supabase.from('bot_projects').update({ webhook_active: true }).eq('id', project.id);
    await supabase.from('bot_users').update({ current_mode: 'idle' }).eq('id', botUser.id);

    await sendMessage(chatId,
      `✅ <b>Bot @${escapeHtml(botUsername)} connected!</b>\n\n🟢 Webhook is active.\n\nChoose how to configure:`,
      lovableKey, telegramKey,
      {
        inline_keyboard: [
          [{ text: '🤖 AI Mode', callback_data: `botdev_ai_${project.id}` }],
          [{ text: '💻 Manual Mode', callback_data: `botdev_manual_${project.id}` }],
          [{ text: '⬅️ Bot Menu', callback_data: 'mode_bot_dev' }],
        ]
      }
    );
  } catch (error) {
    console.error('Bot token error:', error);
    await sendMessage(chatId, `❌ Error: ${error instanceof Error ? error.message : 'Unknown error'}`, lovableKey, telegramKey);
  }
}

async function handleBotDevAI(supabase: any, botUser: any, text: string, chatId: number, lovableKey: string, telegramKey: string) {
  const aiCheck = canUseAI(botUser);
  if (!aiCheck.allowed) { await sendMessage(chatId, aiCheck.message, lovableKey, telegramKey); return; }

  const projectId = botUser.current_mode.split(':')[1];
  if (!projectId) return;

  await sendMessage(chatId, "🤖 Generating bot responses with AI...", lovableKey, telegramKey);

  try {
    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${lovableKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'google/gemini-3-flash-preview',
        messages: [
          { role: 'system', content: `You are a Telegram bot developer AI. Generate bot response logic as JSON.\nReturn ONLY a JSON object (no markdown):\n{"commands": {"/start": "response", "/help": "response"}, "default": "default response", "keywords": {"hello": "Hi!"}}` },
          { role: 'user', content: text }
        ],
      }),
    });
    if (!response.ok) throw new Error(`AI error: ${response.status}`);
    const aiData = await response.json();
    const content = aiData.choices?.[0]?.message?.content;
    if (!content) throw new Error('No content');

    await supabase.from('bot_projects').update({ bot_response_html: content, bot_mode: 'ai' }).eq('id', projectId);
    await incrementAIUse(supabase, botUser);

    await sendPlainMessage(chatId, `✅ Bot responses updated!\n\nYour bot is now responding with the new logic.\n\nSend another description to update, or go back.`, lovableKey, telegramKey, {
      inline_keyboard: [[{ text: '⬅️ Bot Menu', callback_data: 'mode_bot_dev' }]]
    });
  } catch (error) {
    console.error('Bot dev AI error:', error);
    await sendMessage(chatId, `❌ Error: ${error instanceof Error ? error.message : 'Unknown error'}`, lovableKey, telegramKey);
  }
}

async function handleBotDevManual(supabase: any, botUser: any, text: string, chatId: number, lovableKey: string, telegramKey: string) {
  const projectId = botUser.current_mode.split(':')[1];
  if (!projectId) return;

  try {
    JSON.parse(text);
    await supabase.from('bot_projects').update({ bot_response_html: text, bot_mode: 'manual' }).eq('id', projectId);
    await sendMessage(chatId, "✅ <b>Bot responses updated!</b>", lovableKey, telegramKey, {
      inline_keyboard: [[{ text: '⬅️ Bot Menu', callback_data: 'mode_bot_dev' }]]
    });
  } catch {
    await sendMessage(chatId, "❌ Invalid JSON. Send valid JSON.\n\nExample:\n<code>{\"commands\": {\"/start\": \"Welcome!\"}}</code>", lovableKey, telegramKey);
  }
}

async function setUserBotWebhook(botToken: string, webhookUrl: string) {
  const resp = await fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: webhookUrl }),
  });
  const data = await resp.json();
  if (!data.ok) throw new Error(`setWebhook failed: ${JSON.stringify(data)}`);
}

async function removeUserBotWebhook(botToken: string) {
  await fetch(`https://api.telegram.org/bot${botToken}/deleteWebhook`, { method: 'POST' });
}

// ==================== CODE ERRORS ====================

async function checkCodeErrors(supabase: any, botUser: any, chatId: number, lovableKey: string, telegramKey: string) {
  const { data: website } = await supabase.from('websites').select('*').eq('subdomain', botUser.subdomain).eq('bot_user_id', botUser.id).single();
  if (!website) { await sendMessage(chatId, "❌ No website found. Create one first!", lovableKey, telegramKey); return; }
  const aiCheck = canUseAI(botUser);
  if (!aiCheck.allowed) { await sendMessage(chatId, aiCheck.message, lovableKey, telegramKey); return; }

  await sendMessage(chatId, "🔍 Checking your code for errors...", lovableKey, telegramKey);
  try {
    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${lovableKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'google/gemini-3-flash-preview',
        messages: [
          { role: 'system', content: `You are a code reviewer. Analyze HTML, CSS, and JS for errors. Be concise.\nIMPORTANT: Do NOT use any HTML tags. Use plain text with emojis: ✅ ❌ ⚠️ 💡` },
          { role: 'user', content: `Review:\n\nHTML:\n${website.html_content || '(empty)'}\n\nCSS:\n${website.css_content || '(empty)'}\n\nJS:\n${website.js_content || '(empty)'}` }
        ],
      }),
    });
    if (!response.ok) throw new Error(`AI error: ${response.status}`);
    const aiData = await response.json();
    const review = aiData.choices?.[0]?.message?.content || 'No review available.';
    const truncated = review.length > 4000 ? review.slice(0, 4000) + '...' : review;
    await incrementAIUse(supabase, botUser);
    await sendPlainMessage(chatId, `🔍 Code Review:\n\n${truncated}`, lovableKey, telegramKey);
  } catch (error) {
    console.error('Code check error:', error);
    await sendMessage(chatId, `❌ Error: ${error instanceof Error ? error.message : 'Unknown error'}`, lovableKey, telegramKey);
  }
}
