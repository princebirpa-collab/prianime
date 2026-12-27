async function cinemetaFeed(req,res,kind,mode,q,page){
 const type=kind==="tv"?"series":"movie";
 const base="https://v3-cinemeta.strem.io/catalog/"+type+"/top";
 const extra=[];
 if(mode==="search")extra.push("search="+encodeURIComponent(q));
 const skip=(page-1)*20;
 if(skip>0)extra.push("skip="+skip);
 const endpoint=base+(extra.length?"/"+extra.join("&"):"")+".json";
 const url=new URL(endpoint);
 try{
  const data=await fetchRetry(url.toString());
  const metas=Array.isArray(data.metas)?data.metas:[];
  const results=metas.filter(x=>x&&x.id&&x.name&&!(Array.isArray(x.genres)&&x.genres.some(g=>String(g).toLowerCase()==="animation"))).slice(0,20).map(x=>{
   const release=String(x.releaseInfo||"");
   const year=(release.match(/\d{4}/)||[])[0]||"";
   return{id:String(x.id),title:String(x.name||"Untitled"),overview:String(x.description||"").slice(0,1200),poster:x.poster||null,backdrop:x.background||null,year,releaseDate:release,rating:Number(x.imdbRating)||0,seasons:0,episodes:0,genres:Array.isArray(x.genres)?x.genres:[],media_type:kind};
  });
  return send(res,200,{kind,mode,page,results,total_pages:metas.length>=20?page+1:page,total_results:null,attribution:"Cinemeta metadata",source:"Cinemeta"});
 }catch{return send(res,502,{error:"The TV and movie catalogue providers are temporarily unavailable"});}
}
async function tmdbFeed(req,res){
 const kind=String(req.query?.kind||"tv");
 if(!["tv","movie"].includes(kind))return send(res,400,{error:"Invalid kind"});
 const mode=String(req.query?.mode||"trending");
 if(!["trending","popular","top_rated","search","upcoming"].includes(mode))return send(res,400,{error:"Invalid mode"});
 const q=String(req.query?.q||"").trim().slice(0,120);
 if(mode==="search"&&!q)return send(res,400,{error:"Search query required"});
 const page=Math.max(1,Math.min(500,parseInt(req.query?.page,10)||1));
 const auth=tmdbAuth();
 if(!auth&&mode==="upcoming")return send(res,503,{error:"Upcoming release dates require TMDB_API_KEY or TMDB_API_READ_ACCESS_TOKEN in Vercel Production environment."});
 if(!auth)return cinemetaFeed(req,res,kind,mode,q,page);
 const path=mode==="search"?`search/${kind}`:mode==="trending"?`trending/${kind}/week`:mode==="upcoming"?(kind==="movie"?"movie/upcoming":"discover/tv"):mode==="top_rated"?`${kind}/top_rated`:`${kind}/popular`;
 const url=new URL(`https://api.themoviedb.org/3/${path}`);
 if(auth.key)url.searchParams.set("api_key",auth.key);url.searchParams.set("page",String(page));if(q)url.searchParams.set("query",q);if(mode==="upcoming"){url.searchParams.set("region","IN");if(kind==="tv"){const today=new Date().toISOString().slice(0,10);const later=new Date(Date.now()+90*86400000).toISOString().slice(0,10);url.searchParams.set("air_date.gte",today);url.searchParams.set("air_date.lte",later);url.searchParams.set("sort_by","first_air_date.asc");}}
 try{
  const data=await fetchRetry(url.toString(),{headers:auth.headers});
  return send(res,200,{kind,mode,page,region:mode==="upcoming"?"IN":undefined,results:(data.results||[]).filter(x=>x&&x.id&&x.poster_path&&(!Array.isArray(x.genre_ids)||!x.genre_ids.includes(16))).map(x=>({id:x.id,title:x.name||x.title||"Untitled",overview:String(x.overview||"").slice(0,1200),poster:x.poster_path?"https://image.tmdb.org/t/p/w500"+x.poster_path:null,backdrop:x.backdrop_path?"https://image.tmdb.org/t/p/w1280"+x.backdrop_path:null,year:String(x.first_air_date||x.release_date||"").slice(0,4),releaseDate:String(x.first_air_date||x.release_date||""),status:String(x.status||""),seasons:Number(x.number_of_seasons)||0,episodes:Number(x.number_of_episodes)||0,genres:Array.isArray(x.genre_ids)?x.genre_ids:[],rating:Number(x.vote_average)||0,media_type:kind})),total_pages:Math.min(500,data.total_pages||1),total_results:data.total_results||0,attribution:"TMDB metadata",source:"TMDB"});
 }catch{return cinemetaFeed(req,res,kind,mode,q,page);}
}
function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=900");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(payload));
}

function tmdbAuth() {
  const token = process.env.TMDB_API_READ_ACCESS_TOKEN;
  const key = process.env.TMDB_API_KEY;
  if (!token && !key) return null;
  return token ? { headers: { Accept: "application/json", Authorization: "Bearer " + token }, key: null } : { headers: { Accept: "application/json" }, key };
}
async function tmdbJson(path, params = {}) {
  const auth = tmdbAuth();
  if (!auth) throw new Error("TMDB credentials are not configured");
  const url = new URL("https://api.themoviedb.org/3/" + path);
  for (const [name, value] of Object.entries(params)) if (value != null) url.searchParams.set(name, String(value));
  if (auth.key) url.searchParams.set("api_key", auth.key);
  const response = await fetch(url.toString(), { headers: auth.headers, signal: AbortSignal.timeout(6500) });
  if (!response.ok) throw new Error("TMDB returned " + response.status);
  return response.json();
}
async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6500) });
  if (!response.ok) throw new Error("Provider returned " + response.status);
  return response.json();
}

function normalizeCinemeta(meta, kind) {
  const videos = Array.isArray(meta.videos) ? meta.videos : [];
  const seasons = [...new Set(videos.map((v) => Number(v.season)).filter((n) => Number.isSafeInteger(n) && n > 0))].sort((a,b) => a-b);
  return {
    id: String(meta.id || ""),
    kind,
    title: String(meta.name || "Untitled"),
    overview: String(meta.description || ""),
    poster: meta.poster || null,
    backdrop: meta.background || null,
    releaseDate: String(meta.releaseInfo || ""),
    year: String(meta.releaseInfo || "").match(/\d{4}/)?.[0] || "",
    rating: Number(meta.imdbRating) || 0,
    genres: Array.isArray(meta.genres) ? meta.genres : [],
    runtime: meta.runtime || null,
    status: "",
    seasons: seasons.length,
    episodes: videos.length,
    seasonList: seasons.map((season) => ({ season, title: "Season " + season, episodes: videos.filter((v) => Number(v.season) === season).length, releaseDate: "" })),
    episodeList: videos.slice(0, 200).map((v) => ({
      id: String(v.id || ""),
      title: String(v.title || "Episode"),
      season: Number(v.season) || 1,
      episode: Number(v.episode) || 1,
      releaseDate: String(v.released || ""),
      overview: String(v.overview || ""),
      thumbnail: v.thumbnail || null
    })),
    cast: [],
    source: "Cinemeta"
  };
}


async function mediaDetail(req,res){
 const kind=String(req.query?.kind||"");const originalId=String(req.query?.id||"").trim();
 if(!["tv","movie"].includes(kind)||!originalId||originalId.length>120||!/^[\w.-]+$/.test(originalId))return send(res,400,{error:"A valid media kind and title ID are required."});
 const auth=tmdbAuth();
 // A numeric ID from the Movies/Series catalogue is a TMDB ID. Do not
 // send it to Cinemeta as if it were an IMDb ID when TMDB credentials
 // are missing; return an actionable configuration error instead.
 if(!auth && /^\d+$/.test(originalId)){
  return send(res,503,{error:"TMDB credentials are not configured. Add TMDB_API_READ_ACCESS_TOKEN (recommended) or TMDB_API_KEY to the Vercel Production environment, then redeploy.",code:"TMDB_CREDENTIALS_MISSING"});
 }
 if(auth){
  try{
   let tmdbId=originalId;
   if(/^tt\d+$/.test(originalId)){
    const found=await tmdbJson("find/"+encodeURIComponent(originalId),{external_source:"imdb_id"});
    const matches=kind==="tv"?(found.tv_results||[]):(found.movie_results||[]);
    if(matches.length)tmdbId=String(matches[0].id);
   }
   if(/^\d+$/.test(tmdbId)){
    const tv=kind==="tv";
    const data=await tmdbJson(kind+"/"+encodeURIComponent(tmdbId),{append_to_response:"credits,videos"});
    let releaseDate=data.first_air_date||data.release_date||"",releaseDateRegion="TMDB";
    if(!tv){
     try{
      const releases=await tmdbJson("movie/"+encodeURIComponent(tmdbId)+"/release_dates");
      const india=(releases.results||[]).find(x=>x.iso_3166_1==="IN");
      const preferred=india?.release_dates?.find(x=>x.type===3)||india?.release_dates?.[0];
      if(preferred?.release_date){releaseDate=preferred.release_date.slice(0,10);releaseDateRegion="India";}
     }catch{}
    }
    let watchProviders=null;
    try{
     const providerData=await tmdbJson(kind+"/"+encodeURIComponent(tmdbId)+"/watch/providers");
     const region=providerData.results?.IN||providerData.results?.US||null;
     if(region)watchProviders={region:providerData.results?.IN?"IN":"US",link:region.link||null,providers:[...(region.flatrate||[]),...(region.rent||[]),...(region.buy||[])]};
    }catch{}
    return send(res,200,{id:String(data.id),playbackId:String(data.id),kind,title:data.name||data.title||"Untitled",overview:data.overview||"",poster:data.poster_path?"https://image.tmdb.org/t/p/w500"+data.poster_path:null,backdrop:data.backdrop_path?"https://image.tmdb.org/t/p/w1280"+data.backdrop_path:null,releaseDate,releaseDateSource:releaseDateRegion,year:String(releaseDate||"").slice(0,4),rating:Number(data.vote_average)||0,genres:(data.genres||[]).map(g=>g.name),runtime:data.runtime||data.episode_run_time?.[0]||null,status:data.status||"",seasons:tv?(data.number_of_seasons||0):0,episodes:tv?(data.number_of_episodes||0):0,seasonList:(data.seasons||[]).map(s=>({season:s.season_number,title:s.name,episodes:s.episode_count,poster:s.poster_path?"https://image.tmdb.org/t/p/w342"+s.poster_path:null,releaseDate:s.air_date||""})),episodeList:[],cast:(data.credits?.cast||[]).slice(0,12).map(person=>({name:person.name,character:person.character,photo:person.profile_path?"https://image.tmdb.org/t/p/w185"+person.profile_path:null})),watchProviders:(watchProviders?.providers||[]).map(p=>({name:p.provider_name,logo:p.logo_path?"https://image.tmdb.org/t/p/w92"+p.logo_path:null})),watchLink:watchProviders?.link||null,watchRegion:watchProviders?.region||null,source:"TMDB"});
   }
  }catch{}
 }
 try{
  const type=kind==="tv"?"series":"movie";
  const data=await getJson("https://v3-cinemeta.strem.io/meta/"+type+"/"+encodeURIComponent(originalId)+".json");
  if(!data.meta)return send(res,404,{error:"Title details were not found."});
  const meta=data.meta, normalized=normalizeCinemeta(meta,kind);
  // Cinemeta IDs are commonly IMDb IDs (tt...), not TMDB numeric IDs.
  // Resolve the IMDb ID against TMDB, then verify the title before exposing playbackId.
  if(auth && /^tt\\d+$/.test(originalId)){
   try{
    const found=await tmdbJson("find/"+encodeURIComponent(originalId),{external_source:"imdb_id"});
    const matches=kind==="tv"?(found.tv_results||[]):(found.movie_results||[]);
    const candidate=matches[0];
    if(candidate?.id){
     const verified=await tmdbJson(kind+"/"+candidate.id,{append_to_response:"credits,videos"});
     const metaTitle=String(meta.name||"").trim().toLowerCase();
     const tmdbTitle=String(verified.name||verified.title||"").trim().toLowerCase();
     if(metaTitle&&tmdbTitle&&(metaTitle===tmdbTitle||metaTitle.includes(tmdbTitle)||tmdbTitle.includes(metaTitle))){
      return send(res,200,{...normalized,id:String(verified.id),playbackId:String(verified.id),title:verified.name||verified.title||normalized.title,overview:verified.overview||normalized.overview,poster:verified.poster_path?"https://image.tmdb.org/t/p/w500"+verified.poster_path:normalized.poster,backdrop:verified.backdrop_path?"https://image.tmdb.org/t/p/w1280"+verified.backdrop_path:normalized.backdrop,releaseDate:verified.first_air_date||verified.release_date||normalized.releaseDate,rating:Number(verified.vote_average)||normalized.rating,genres:(verified.genres||[]).map(g=>g.name),runtime:verified.runtime||verified.episode_run_time?.[0]||null,seasons:kind==="tv"?(verified.number_of_seasons||0):0,episodes:kind==="tv"?(verified.number_of_episodes||0):0,seasonList:(verified.seasons||[]).map(s=>({season:s.season_number,title:s.name,episodes:s.episode_count,poster:s.poster_path?"https://image.tmdb.org/t/p/w342"+s.poster_path:null,releaseDate:s.air_date||""})),cast:(verified.credits?.cast||[]).slice(0,12).map(person=>({name:person.name,character:person.character,photo:person.profile_path?"https://image.tmdb.org/t/p/w185"+person.profile_path:null})),source:"Cinemeta + verified TMDB"});
     }
    }
   }catch{}
  }
  return send(res,200,normalized);
 }catch{return send(res,502,{error:"Title details are temporarily unavailable. Please retry."});}
}
const ANILIST="https://graphql.anilist.co", KITSU="https://kitsu.io/api/edge/anime";
const QUERY=`query ($page:Int!,$sort:[MediaSort]!,$season:MediaSeason,$year:Int,$status:MediaStatus){Page(page:$page,perPage:25){pageInfo{total currentPage lastPage hasNextPage} media(type:ANIME,isAdult:false,season:$season,seasonYear:$year,status:$status,sort:$sort){id title{romaji english native} coverImage{large extraLarge} averageScore popularity episodes status format season seasonYear startDate{year month day} nextAiringEpisode{episode timeUntilAiring}}}}`;
async function fetchRetry(url,options={}){let last;for(let i=0;i<3;i++){try{let r=await fetch(url,{...options,headers:{Accept:"application/json",...(options.headers||{})},signal:AbortSignal.timeout(5000)});if(r.status===405&&String(url).startsWith(ANILIST)&&options.method==="POST"){const body=typeof options.body==="string"?JSON.parse(options.body):{};const getUrl=new URL(ANILIST);getUrl.searchParams.set("query",String(body.query||""));if(body.variables&&Object.keys(body.variables).length)getUrl.searchParams.set("variables",JSON.stringify(body.variables));r=await fetch(getUrl.toString(),{method:"GET",headers:{Accept:"application/json","User-Agent":"PRI-ANIME/1.0 (catalog request)"},signal:AbortSignal.timeout(5000)});}if(!r.ok){last=new Error("HTTP "+r.status);if(r.status<500&&r.status!==429)throw last;}else return await r.json();}catch(e){last=e;if(e.status&&e.status<500&&e.status!==429)throw e;}if(i<2)await new Promise(resolve=>setTimeout(resolve,250*2**i));}throw last||new Error("Provider unavailable");}
function current(){const m=new Date().getUTCMonth();return{season:m<3?"WINTER":m<6?"SPRING":m<9?"SUMMER":"FALL",year:new Date().getUTCFullYear()};}
function safe(entry){const a=entry.attributes||{},r=String(a.ageRating||"").toUpperCase(),g=String(a.ageRatingGuide||"").toUpperCase();return a.nsfw!==true&&!["R","R18","R18+","NC-17"].includes(r)&&!/(18\s*\\+|R18|NC-17|ADULT)/.test(g);}
function normalizeKitsu(e){const a=e.attributes||{},t=a.titles||{};return{id:"kitsu-"+e.id,source:"kitsu",title:t.en||a.canonicalTitle||t.en_jp||"Untitled anime",image:a.posterImage?.large||a.posterImage?.original||a.posterImage?.medium||"",episodes:a.episodeCount||null,status:a.status||"current",format:a.showType||"TV",nextAiringEpisode:null,startDate:a.startDate||null};}
export default async function handler(req,res){
 if(String(req.query?.detail||"")==="1"){if(req.method!=="GET"){res.setHeader("Allow","GET");return send(res,405,{error:"Method not allowed"});}return mediaDetail(req,res);}
 if(String(req.query?.tmdb||'')==='1'){if(req.method!=='GET'){res.setHeader('Allow','GET');return send(res,405,{error:'Method not allowed'});}return tmdbFeed(req,res);}

 if(req.method!=="GET"){res.setHeader("Allow","GET");return send(res,405,{error:"Method not allowed"});}
 const page=Math.max(1,Math.min(100,Number(req.query?.page)||1)),mode=String(req.query?.mode||"popular"),view=String(req.query?.view||"current"),s=current(),seasonal=mode==="seasonal",upcoming=seasonal&&view==="upcoming",sort=mode==="top"?["SCORE_DESC"]:["POPULARITY_DESC"],status=upcoming?"NOT_YET_RELEASED":seasonal?"RELEASING":null;
 const kp=new URLSearchParams({"page[limit]":"20","page[offset]":String((page-1)*20),sort:mode==="top"?"-averageRating":"-userCount"});if(seasonal)kp.set("filter[status]",upcoming?"upcoming":"current");
 const [a,k]=await Promise.allSettled([fetchRetry(ANILIST,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query:QUERY,variables:{page,sort,season:seasonal?s.season:null,year:seasonal?s.year:null,status}})}),fetchRetry(KITSU+"?"+kp,{headers:{Accept:"application/vnd.api+json"}})]);
 const pageData=a.status==="fulfilled"&&!a.value.errors?.length?a.value.data?.Page:null,ani=pageData?.media||[],kits=k.status==="fulfilled"?(k.value.data||[]).filter(safe):[],normalized= kits.map(normalizeKitsu),seen=new Set(ani.map(x=>(x.title?.english||x.title?.romaji||"").toLowerCase())),data=[...ani.map(x=>({id:String(x.id),source:"anilist",title:x.title?.english||x.title?.romaji||"Untitled anime",image:x.coverImage?.extraLarge||x.coverImage?.large||"",episodes:x.episodes||null,status:x.status||"",format:x.format||"TV",nextAiringEpisode:x.nextAiringEpisode||null,startDate:x.startDate||null})),...normalized.filter(x=>!seen.has(x.title.toLowerCase()))];
 if(!pageData&&!kits.length)return send(res,200,{page,mode,anilist:[],mal:[],kitsu:[],data:[],providers:{anilist:"unavailable",kitsu:"unavailable",jikan:"retired"},degraded:true});
 return send(res,200,{page,mode,anilist:ani,mal:[],kitsu:k.status==="fulfilled"?k.value.data||[]:[],data,providers:{anilist:pageData?"ok":"unavailable",kitsu:k.status==="fulfilled"?"ok":"unavailable",jikan:"retired"},totals:{anilist:pageData?.pageInfo?.total||null,kitsu:k.value?.meta?.count||null},hasNext:Boolean(pageData?.pageInfo?.hasNextPage)||(k.status==="fulfilled"&&page*20<Number(k.value?.meta?.count||0)),season:seasonal?s.season:null,year:seasonal?s.year:null});
}