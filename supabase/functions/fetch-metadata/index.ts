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
    const { url } = await req.json();
    
    if (!url) {
      return new Response(JSON.stringify({ error: 'URL is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; MetadataBot/1.0)',
        'Accept': 'text/html'
      }
    });

    const html = await response.text();
    
    // Extract title using regex
    let title = '';
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    if (titleMatch) {
      title = titleMatch[1].trim();
      // Decode HTML entities
      title = title.replace(/&amp;/g, '&')
                   .replace(/&lt;/g, '<')
                   .replace(/&gt;/g, '>')
                   .replace(/&quot;/g, '"')
                   .replace(/&#39;/g, "'")
                   .replace(/&nbsp;/g, ' ');
    }

    // Try og:title if no title found
    if (!title) {
      const ogTitleMatch = html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']*)["']/i) ||
                           html.match(/<meta[^>]*content=["']([^"']*)["'][^>]*property=["']og:title["']/i);
      if (ogTitleMatch) title = ogTitleMatch[1].trim();
    }

    // Fallback to domain name
    if (!title) {
      try {
        title = new URL(url).hostname.replace('www.', '');
      } catch {
        title = url;
      }
    }

    // Get favicon
    let favicon_url = '';
    const domain = new URL(url).origin;
    
    // Try to find favicon in HTML
    const iconMatch = html.match(/<link[^>]*rel=["'](?:shortcut )?icon["'][^>]*href=["']([^"']*)["']/i) ||
                      html.match(/<link[^>]*href=["']([^"']*)["'][^>]*rel=["'](?:shortcut )?icon["']/i);
    
    if (iconMatch) {
      let iconUrl = iconMatch[1];
      if (iconUrl.startsWith('//')) {
        favicon_url = 'https:' + iconUrl;
      } else if (iconUrl.startsWith('/')) {
        favicon_url = domain + iconUrl;
      } else if (!iconUrl.startsWith('http')) {
        favicon_url = domain + '/' + iconUrl;
      } else {
        favicon_url = iconUrl;
      }
    } else {
      // Fallback to Google favicon service
      favicon_url = `https://www.google.com/s2/favicons?domain=${new URL(url).hostname}&sz=64`;
    }

    return new Response(JSON.stringify({ title, favicon_url }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  } catch (error) {
    // Return fallback data on error
    let fallbackTitle = '';
    let fallbackFavicon = '';
    
    try {
      const { url } = await req.clone().json();
      const hostname = new URL(url).hostname;
      fallbackTitle = hostname.replace('www.', '');
      fallbackFavicon = `https://www.google.com/s2/favicons?domain=${hostname}&sz=64`;
    } catch {}

    return new Response(JSON.stringify({ 
      title: fallbackTitle || 'Untitled',
      favicon_url: fallbackFavicon,
      error: error.message 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});
