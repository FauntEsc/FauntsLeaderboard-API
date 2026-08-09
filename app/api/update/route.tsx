import { ImageResponse } from '@vercel/og';

export const runtime = 'nodejs';

export async function POST(req) {

  try {
    const body = await req.json();
    const { webhook_url, message_id, players, server_name, season_name } = body;

    if (!webhook_url || !players) {
      return new Response('Missing webhook_url or players', { status: 400 });
    }

    // Fetch Steam Avatars
    const steamApiKey = "53A830B2B43756B523761DA71FE0BA30";
    const steamIds = players.map(p => p.SteamID || p.steamID || p.steamId).filter(id => id).join(',');
    let steamAvatarMap = {};
    if (steamIds.length > 0) {
      try {
        const steamRes = await fetch(`https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/?key=${steamApiKey}&steamids=${steamIds}`);
        const steamJson = await steamRes.json();
        if (steamJson && steamJson.response && steamJson.response.players) {
          steamJson.response.players.forEach(p => {
            steamAvatarMap[p.steamid] = p.avatarfull;
          });
        }
      } catch (e) {
        console.error("Steam API Error:", e);
      }
    }

    // Pre-fetch avatars to base64 Data URIs (Fix for Netlify Edge Satori)
    const fetchAvatarToBase64 = async (url) => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const arrayBuffer = await res.arrayBuffer();
        const bytes = new Uint8Array(arrayBuffer);
        let binary = '';
        // Process in chunks to avoid maximum call stack size while being extremely fast
        const chunkSize = 8192;
        for (let i = 0; i < bytes.length; i += chunkSize) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
        }
        const base64 = btoa(binary);
        const mimeType = res.headers.get('content-type') || 'image/png';
        return `data:${mimeType};base64,${base64}`;
      } catch (e) {
        return null;
      }
    };

    const topPlayers = players.slice(0, 10);
    let resolvedAvatars = {};
    await Promise.all(topPlayers.map(async (p) => {
      const steamId = p.SteamID || p.steamID || p.steamId;
      const steamUrl = steamAvatarMap[steamId];
      const uiUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(p.PlayerName)}&background=random&color=fff&size=60`;
      const urlToFetch = steamUrl || uiUrl;
      const base64Data = await fetchAvatarToBase64(urlToFetch);
      resolvedAvatars[p.PlayerName] = base64Data;
    }));

    // Pre-fetch logo - use the API's own URL origin to get the logo
    const reqOrigin = new URL(req.url).origin;
    const logoUrl = `${reqOrigin}/logo.png`;
    let logoBase64 = await fetchAvatarToBase64(logoUrl);
    // Fallback: if logo fails (e.g. wrong root dir), use a transparent 1x1 pixel
    if (!logoBase64) {
      logoBase64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    }

    const rowHeight = 100;
    const headerHeight = 180;
    const tableHeaderHeight = 75;
    const padding = 0;
    const totalHeight = headerHeight + tableHeaderHeight + (topPlayers.length * rowHeight) + padding;
    const width = 1400;
    
    // Load Inter fonts for proper weights
    const [interRegular, interBold, interExtraBold] = await Promise.all([
      fetch('https://cdn.jsdelivr.net/fontsource/fonts/inter@latest/latin-400-normal.woff').then(res => res.arrayBuffer()).catch(() => null),
      fetch('https://cdn.jsdelivr.net/fontsource/fonts/inter@latest/latin-700-normal.woff').then(res => res.arrayBuffer()).catch(() => null),
      fetch('https://cdn.jsdelivr.net/fontsource/fonts/inter@latest/latin-800-normal.woff').then(res => res.arrayBuffer()).catch(() => null)
    ]);
    
    let fontsConfig = [];
    if (interRegular) fontsConfig.push({ name: 'Inter', data: interRegular, weight: 400, style: 'normal' });
    if (interBold) fontsConfig.push({ name: 'Inter', data: interBold, weight: 700, style: 'normal' });
    if (interExtraBold) fontsConfig.push({ name: 'Inter', data: interExtraBold, weight: 800, style: 'normal' });

    const imgResponse = new ImageResponse(
      (
        <div style={{ 
          display: 'flex', 
          flexDirection: 'column', 
          width: width, 
          height: totalHeight, 
          backgroundColor: '#000000', 
          color: '#f0f2f2', 
          fontFamily: '"Inter", sans-serif' 
        }}>
          
          <div style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            backgroundColor: 'rgba(20, 20, 20, 0.98)', 
            border: '1px solid rgba(255, 255, 255, 0.08)' 
          }}>
            
            {/* Header */}
            <div style={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center', 
              padding: '35px 50px 30px', 
              borderBottom: '1px solid rgba(255, 255, 255, 0.06)', 
              backgroundColor: '#0d0d0d' 
            }}>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                 <img src={logoBase64} width={100} height={100} style={{ display: 'flex', marginRight: 35 }} />
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                     <div style={{ margin: 0, fontSize: 46, fontWeight: 800, letterSpacing: '0.025em', textTransform: 'uppercase', display: 'flex' }}>
                        LEADERBOARD
                     </div>
                     <div style={{ marginTop: 12, color: 'rgba(255, 255, 255, 0.7)', fontSize: 22, display: 'flex' }}>
                        Top survivors ranked by overall performance
                     </div>
                  </div>
              </div>
              
              {/* Season badge */}
              <div style={{ 
                display: 'flex', 
                flexDirection: 'column', 
                borderLeft: '4px solid #c9ff4b', 
                backgroundColor: '#111111', 
                padding: '16px 24px', 
                alignItems: 'flex-end'
              }}>
                 <span style={{ color: 'rgba(255, 255, 255, 0.7)', fontSize: 18, fontWeight: 700, letterSpacing: '0.2em' }}>SEASON</span>
                 <span style={{ color: '#c9ff4b', fontSize: 42, fontWeight: 700, marginTop: 5 }}>{season_name || "04"}</span>
              </div>
            </div>

            {/* Table Headers */}
            <div style={{ 
              display: 'flex', 
              flexDirection: 'row', 
              backgroundColor: '#0a0a0a', 
              padding: '18px 50px', 
              borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
              color: 'rgba(255, 255, 255, 0.55)', 
              fontSize: 18, 
              fontWeight: 700, 
              letterSpacing: '0.095em', 
              textTransform: 'uppercase' 
            }}>
               <div style={{ width: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>RANK</div>
               <div style={{ flex: 3, display: 'flex', alignItems: 'center', paddingLeft: 15 }}>PLAYER</div>
               <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>KILLS</div>
               <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>DEATHS</div>
               <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>K/D</div>
               <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>ZOMBIES</div>
               <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>AI</div>
               <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>LONGEST</div>
               <div style={{ flex: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>PLAYTIME</div>
            </div>

            {/* Player Rows */}
            {topPlayers.map((p, i) => {
              
              let rowBg = '#0f0f0f';
              let rankBorder = '1px solid rgba(255,255,255,0.08)';
              let rankBg = '#0a0a0a';
              let rankColor = '#666666';
              let accentColor = 'transparent';
              
              if (i === 0) {
                rankBorder = '1px solid rgba(241, 196, 90, 0.48)';
                rankColor = '#f1c45a';
                rankBg = 'rgba(241, 196, 90, 0.1)';
                accentColor = '#f1c45a';
              } else if (i === 1) {
                rankBorder = '1px solid rgba(170, 182, 189, 0.42)';
                rankColor = '#aab6bd';
                rankBg = 'rgba(170, 182, 189, 0.08)';
                accentColor = '#aab6bd';
              } else if (i === 2) {
                rankBorder = '1px solid rgba(199, 137, 87, 0.45)';
                rankColor = '#c78957';
                rankBg = 'rgba(199, 137, 87, 0.09)';
                accentColor = '#c78957';
              }

              let kdColor = '#c9ff4b';
              let kdBg = 'rgba(201, 255, 75, 0.12)';
              const kdVal = parseFloat(p.KD);
              if (kdVal < 1.0) {
                kdColor = '#e78888';
                kdBg = 'rgba(231, 136, 136, 0.1)';
              } else if (kdVal < 2.0) {
                kdColor = '#f2cc6b';
                kdBg = 'rgba(242, 204, 107, 0.1)';
              }

              return (
                <div key={i} style={{ 
                  display: 'flex', 
                  flexDirection: 'row', 
                  alignItems: 'center', 
                  backgroundColor: rowBg, 
                  borderBottom: '2px solid rgba(255,255,255,0.06)', 
                  padding: '15px 50px 15px 0',
                  height: rowHeight
                }}>
                   {/* ACCENT BAR */}
                   <div style={{ width: 25, display: 'flex', alignItems: 'center' }}>
                      {accentColor !== 'transparent' && <div style={{ width: 4, height: 60, backgroundColor: accentColor, borderRadius: '0 2px 2px 0' }}></div>}
                   </div>
                   
                   {/* RANK */}
                   <div style={{ width: 100, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                      <div style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center', 
                        width: 45, 
                        height: 45, 
                        border: rankBorder, 
                        backgroundColor: rankBg, 
                        color: rankColor,
                        fontSize: 22,
                        fontWeight: 700 
                      }}>
                         {i+1}
                      </div>
                   </div>
                   
                   {/* PLAYER */}
                    <div style={{ flex: 3, display: 'flex', alignItems: 'center', paddingLeft: 15 }}>
                      <img 
                        src={resolvedAvatars[p.PlayerName] || "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="}
                        width={60} height={60} 
                        style={{ display: 'flex', borderRadius: 6, marginRight: 22, border: '1px solid rgba(255,255,255,0.13)' }}
                      />
                      {/* Online indicator */}
                      {p.IsOnline ? 
                        <div style={{ width: 14, height: 14, backgroundColor: '#70e05e', borderRadius: '50%', marginRight: 15, boxShadow: '0 0 10px rgba(112, 224, 94, 0.7)' }}></div> : 
                        <div style={{ width: 14, height: 14, backgroundColor: '#60686d', borderRadius: '50%', marginRight: 15 }}></div>
                      }
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                         <span style={{ color: '#f0f2f2', fontSize: 26, fontWeight: 700 }}>{p.PlayerName}</span>
                         <span style={{ color: 'rgba(255, 255, 255, 0.7)', fontSize: 18, marginTop: 6 }}>{p.IsOnline ? 'Online' : 'Offline'}</span>
                      </div>
                   </div>

                   {/* KILLS */}
                   <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255, 255, 255, 0.7)', fontSize: 24, fontWeight: 700 }}>{p.Kills}</div>
                   
                   {/* DEATHS */}
                   <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255, 255, 255, 0.7)', fontSize: 24, fontWeight: 700 }}>{p.Deaths}</div>

                   {/* K/D */}
                   <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                      <div style={{ 
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '6px 14px', 
                        borderRadius: 4, 
                        backgroundColor: kdBg, 
                        color: kdColor, 
                        fontSize: 20, 
                        fontWeight: 700 
                      }}>
                        {p.KD}
                      </div>
                   </div>

                   {/* ZOMBIES */}
                   <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255, 255, 255, 0.7)', fontSize: 24, fontWeight: 700 }}>{p.ZombieKills}</div>

                   {/* AI */}
                   <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255, 255, 255, 0.7)', fontSize: 24, fontWeight: 700 }}>{p.AIKills}</div>

                   {/* LONGEST - joined as single string to avoid two child nodes */}
                   <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255, 255, 255, 0.7)', fontSize: 24, fontWeight: 700 }}>{`${Math.round(p.LongestKill || 0)}m`}</div>

                   {/* PLAYTIME */}
                   <div style={{ flex: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', color: 'rgba(255, 255, 255, 0.7)', fontSize: 24, fontWeight: 700 }}>{p.Playtime}</div>
                </div>
              );
            })}

          </div>
        </div>
      ),
      { 
        width: width, 
        height: totalHeight,
        fonts: fontsConfig.length > 0 ? fontsConfig : undefined
      }
    );

    const imageBuffer = await imgResponse.arrayBuffer();
    
    const formData = new FormData();
    formData.append('payload_json', JSON.stringify({
      attachments: [{
        id: 0,
        filename: "leaderboard.png"
      }]
    }));
    formData.append('files[0]', new Blob([imageBuffer], { type: 'image/png' }), 'leaderboard.png');
    
    let discordRes = null;
    let isEdit = false;

    if (message_id && message_id !== "") {
      const parts = webhook_url.split('/');
      const token = parts.pop();
      const id = parts.pop();
      
      // Try to edit the existing message
      discordRes = await fetch(`https://discord.com/api/webhooks/${id}/${token}/messages/${message_id}?wait=true`, { 
        method: 'PATCH',
        body: formData
      });
      
      if (discordRes.ok) {
        isEdit = true;
      }
    }
    
    if (!isEdit) {
      // Fallback to POST if no message_id, or if the edit failed (e.g. 404 message not found)
      discordRes = await fetch(`${webhook_url}?wait=true`, {
        method: 'POST',
        body: formData
      });
    }
    
    if (!discordRes.ok) {
       const text = await discordRes.text();
       console.error("DISCORD API ERROR:", text);
       return new Response('Discord API Error: ' + text, { status: 500 });
    }
    
    const discordJson = await discordRes.json();
    return new Response(discordJson.id, { status: 200 });

  } catch (err) {
    console.error("API CRASH:", err);
    return new Response(err.message, { status: 500 });
  }
}
