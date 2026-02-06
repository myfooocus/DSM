// Telegram Notification Edge Function
// Sends notifications via Telegram Bot API using user's bot token

Deno.serve(async (req) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const { bot_token, chat_id, message, parse_mode } = await req.json();

    if (!bot_token || !chat_id || !message) {
      return new Response(JSON.stringify({
        error: { code: 'MISSING_PARAMS', message: 'bot_token, chat_id, and message are required' }
      }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Send message via Telegram Bot API
    const telegramUrl = `https://api.telegram.org/bot${bot_token}/sendMessage`;
    
    const response = await fetch(telegramUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chat_id,
        text: message,
        parse_mode: parse_mode || 'HTML',
        disable_web_page_preview: true,
      }),
    });

    const result = await response.json();

    if (!result.ok) {
      return new Response(JSON.stringify({
        error: { code: 'TELEGRAM_ERROR', message: result.description || 'Failed to send message' }
      }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Log notification in database
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (supabaseUrl && serviceRoleKey) {
      await fetch(`${supabaseUrl}/rest/v1/audit_logs`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${serviceRoleKey}`,
          'apikey': serviceRoleKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'telegram.notification.sent',
          entity_type: 'notification',
          details: { chat_id, message_id: result.result?.message_id },
        }),
      });
    }

    return new Response(JSON.stringify({
      data: { success: true, message_id: result.result?.message_id }
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  } catch (error) {
    return new Response(JSON.stringify({
      error: { code: 'INTERNAL_ERROR', message: error.message }
    }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});