// Trello Sync Edge Function
// Bidirectional sync between Leader Hub tasks and Trello cards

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
    const { action, api_key, api_token, board_id, task, user_id } = await req.json();

    if (!api_key || !api_token || !board_id) {
      return new Response(JSON.stringify({
        error: { code: 'MISSING_PARAMS', message: 'api_key, api_token, and board_id are required' }
      }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const trelloBase = 'https://api.trello.com/1';
    const authParams = `key=${api_key}&token=${api_token}`;

    // Status mapping
    const statusToListName: Record<string, string> = {
      'open': 'To Do',
      'in_progress': 'Doing',
      'pending_approval': 'Doing',
      'completed': 'Done',
      'rejected': 'To Do',
    };

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (action === 'sync_to_trello' && task) {
      // Get board lists
      const listsResponse = await fetch(`${trelloBase}/boards/${board_id}/lists?${authParams}`);
      if (!listsResponse.ok) {
        throw new Error('Failed to fetch Trello lists');
      }
      const lists = await listsResponse.json();
      
      const targetListName = statusToListName[task.status] || 'To Do';
      const targetList = lists.find((l: { name: string }) => l.name === targetListName);
      
      if (!targetList) {
        throw new Error(`List "${targetListName}" not found on board`);
      }

      // Create or update card
      const cardResponse = await fetch(`${trelloBase}/cards?${authParams}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: task.title,
          desc: task.description || '',
          idList: targetList.id,
          due: task.due_date || null,
        }),
      });

      if (!cardResponse.ok) {
        const error = await cardResponse.json();
        throw new Error(error.message || 'Failed to create Trello card');
      }

      const card = await cardResponse.json();

      // Log audit
      if (supabaseUrl && serviceRoleKey && user_id) {
        await fetch(`${supabaseUrl}/rest/v1/audit_logs`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${serviceRoleKey}`,
            'apikey': serviceRoleKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            user_id: user_id,
            action: 'trello.card.created',
            entity_type: 'task',
            entity_id: task.id,
            details: { card_id: card.id, card_url: card.url },
          }),
        });
      }

      return new Response(JSON.stringify({
        data: { card_id: card.id, card_url: card.url }
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (action === 'import_from_trello') {
      // Get all cards from board
      const cardsResponse = await fetch(`${trelloBase}/boards/${board_id}/cards?${authParams}`);
      if (!cardsResponse.ok) {
        throw new Error('Failed to fetch Trello cards');
      }
      const cards = await cardsResponse.json();

      // Get lists for status mapping
      const listsResponse = await fetch(`${trelloBase}/boards/${board_id}/lists?${authParams}`);
      const lists = await listsResponse.json();
      const listMap = new Map(lists.map((l: { id: string; name: string }) => [l.id, l.name]));

      const listNameToStatus: Record<string, string> = {
        'To Do': 'open',
        'Doing': 'in_progress',
        'Done': 'completed',
      };

      const importedTasks = cards.map((card: { id: string; name: string; desc: string; idList: string; due: string }) => ({
        trello_card_id: card.id,
        title: card.name,
        description: card.desc,
        status: listNameToStatus[listMap.get(card.idList) as string] || 'open',
        due_date: card.due,
      }));

      return new Response(JSON.stringify({
        data: { tasks: importedTasks, count: importedTasks.length }
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({
      error: { code: 'INVALID_ACTION', message: 'Valid actions: sync_to_trello, import_from_trello' }
    }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  } catch (error) {
    return new Response(JSON.stringify({
      error: { code: 'INTERNAL_ERROR', message: error.message }
    }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});