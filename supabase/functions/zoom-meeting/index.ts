// Zoom Meeting Edge Function
// Creates Zoom meetings using OAuth access token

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
    const { access_token, topic, start_time, duration, task_id, user_id } = await req.json();

    if (!access_token || !topic) {
      return new Response(JSON.stringify({
        error: { code: 'MISSING_PARAMS', message: 'access_token and topic are required' }
      }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Create meeting via Zoom API
    const zoomResponse = await fetch('https://api.zoom.us/v2/users/me/meetings', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        topic: topic,
        type: 2, // Scheduled meeting
        start_time: start_time || new Date().toISOString(),
        duration: duration || 30,
        timezone: 'UTC',
        settings: {
          host_video: true,
          participant_video: true,
          join_before_host: true,
          mute_upon_entry: false,
          auto_recording: 'none',
        },
      }),
    });

    if (!zoomResponse.ok) {
      const errorData = await zoomResponse.json();
      return new Response(JSON.stringify({
        error: { code: 'ZOOM_API_ERROR', message: errorData.message || 'Failed to create meeting' }
      }), { status: zoomResponse.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const meeting = await zoomResponse.json();

    // Store meeting in database
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (supabaseUrl && serviceRoleKey && task_id && user_id) {
      await fetch(`${supabaseUrl}/rest/v1/task_meetings`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${serviceRoleKey}`,
          'apikey': serviceRoleKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          task_id: task_id,
          provider: 'zoom',
          meeting_id: String(meeting.id),
          meeting_url: meeting.join_url,
          topic: meeting.topic,
          start_time: meeting.start_time,
          duration: meeting.duration,
          created_by: user_id,
        }),
      });

      // Log audit
      await fetch(`${supabaseUrl}/rest/v1/audit_logs`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${serviceRoleKey}`,
          'apikey': serviceRoleKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_id: user_id,
          action: 'zoom.meeting.created',
          entity_type: 'task',
          entity_id: task_id,
          details: { meeting_id: meeting.id, join_url: meeting.join_url },
        }),
      });
    }

    return new Response(JSON.stringify({
      data: {
        meeting_id: meeting.id,
        join_url: meeting.join_url,
        start_url: meeting.start_url,
        topic: meeting.topic,
        start_time: meeting.start_time,
        duration: meeting.duration,
      }
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  } catch (error) {
    return new Response(JSON.stringify({
      error: { code: 'INTERNAL_ERROR', message: error.message }
    }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});