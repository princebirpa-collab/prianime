async function cinemetaFeed(req,res,kind,mode,q,page){
 const type=kind==="tv"?"series":"movie";
 const base="https://v3-cinemeta.strem.io/catalog/"+type+"/top";
 const endpoint=mode==="search"?base+"/search="+encodeURIComponent(q)+".json":base+".json";
 const url=new URL(endpoint);url.searchParams.set("skip",String((page-1)*20));
 try{
  const data=await fetchRetry(url.toString());
  const metas=Array.isArray(data.metas)?data.metas:[];
  const results=metas.filter(x=>x&&x.id&&x.name&&!(Array.isArray(x.genres)&&x.genres.some(g=>String(g).toLowerCase()==="animation"))).slice(0,20).map(x=>{
   const release=String(x.releaseInfo||"");
   const year=(release.match(/\\d{4}/)||[])[0]||"";
   return{id:String(x.id),title:String(x.name||"Untitled"),overview:String(x.description||"").slice(0,1200),poster:x.poster||null,backdrop:x.background||null,year,releaseDate:release,rating:Number(x.imdbRating)||0,seasons:0,episodes:0,genres:Array.isArray(x.genres)?x.genres:[],media_type:kind};
  });
  return send(res,200,{kind,mode,page,results,total_pages:metas.length>=20?page+1:page,total_results:null,attribution:"Cinemeta metadata",source:"Cinemeta"});
 }catch{return send(res,502,{error:"The TV and movie catalogue providers are temporarily unavailable"});}
}
async function tmdbFeed(req,res){
 const kind=String(req.query?.kind||"tv");
 if(!["tv","movie"].includes(kind))return send(res,400,{error:"Invalid kind"});
 const mode=String(req.query?.mode||"trending");
 if(!["trending","popular","search"].includes(mode))return send(res,400,{error:"Invalid mode"});
 const q=String(req.query?.q||"").trim().slice(0,120);
 if(mode==="search"&&!q)return send(res,400,{error:"Search query required"});
 const page=Math.max(1,Math.min(500,parseInt(req.query?.page,10)||1));
 const key=process.env.TMDB_API_KEY;
 if(!key)return cinemetaFeed(req,res,kind,mode,q,page);
 const path=mode==="search"?`search/${kind}`:mode==="trending"?`trending/${kind}/week`:`${kind}/popular`;
 const url=new URL(`https://api.themoviedb.org/3/${path}`);
 url.searchParams.set("api_key",key);url.searchParams.set("page",String(page));if(q)url.searchParams.set("query",q);
 try{
  const data=await fetchRetry(url.toString());
  return send(res,200,{kind,mode,page,results:(data.results||[]).filter(x=>x&&x.id&&x.poster_path&&(!Array.isArray(x.genre_ids)||!x.genre_ids.includes(16))).map(x=>({id:x.id,title:x.name||x.title||"Untitled",overview:String(x.overview||"").slice(0,1200),poster:x.poster_path?"https://image.tmdb.org/t/p/w500"+x.poster_path:null,backdrop:x.backdrop_path?"https://image.tmdb.org/t/p/w1280"+x.backdrop_path:null,year:String(x.first_air_date||x.release_date||"").slice(0,4),releaseDate:String(x.first_air_date||x.release_date||""),status:String(x.status||""),seasons:Number(x.number_of_seasons)||0,episodes:Number(x.number_of_episodes)||0,genres:Array.isArray(x.genre_ids)?x.genre_ids:[],rating:Number(x.vote_average)||0,media_type:kind})),total_pages:Math.min(500,data.total_pages||1),total_results:data.total_results||0,attribution:"TMDB metadata",source:"TMDB"});
 }catch{return cinemetaFeed(req,res,kind,mode,q,page);}
}
const ANILIST="https://graphql.anilist.co", KITSU="https://kitsu.io/api/edge/anime";
const QUERY=`query ($page:Int!,$sort:[MediaSort]!,$season:MediaSeason,$year:Int,$status:MediaStatus){Page(page:$page,perPage:25){pageInfo{total currentPage lastPage hasNextPage} media(type:ANIME,isAdult:false,season:$season,seasonYear:$year,status:$status,sort:$sort){id title{romaji english native} coverImage{large extraLarge} averageScore popularity episodes status format season seasonYear startDate{year month day} nextAiringEpisode{episode timeUntilAiring}}}}`;
function send(res,status,payload){res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","public, s-maxage=300, stale-while-revalidate=900");res.setHeader("X-Content-Type-Options","nosniff");res.end(JSON.stringify(payload));}
async function fetchRetry(url,options={}){let last;for(let i=0;i<3;i++){try{const r=await fetch(url,{...options,headers:{Accept:"application/json",...(options.headers||{})},signal:AbortSignal.timeout(5000)});if(!r.ok){last=new Error("HTTP "+r.status);if(r.status<500&&r.status!==429)throw last;}else return await r.json();}catch(e){last=e;if(e.status&&e.status<500&&e.status!==429)throw e;}if(i<2)await new Promise(resolve=>setTimeout(resolve,250*2**i));}throw last||new Error("Provider unavailable");}
function current(){const m=new Date().getUTCMonth();return{season:m<3?"WINTER":m<6?"SPRING":m<9?"SUMMER":"FALL",year:new Date().getUTCFullYear()};}
function safe(entry){const a=entry.attributes||{},r=String(a.ageRating||"").toUpperCase(),g=String(a.ageRatingGuide||"").toUpperCase();return a.nsfw!==true&&!["R","R18","R18+","NC-17"].includes(r)&&!/(18\s*\\+|R18|NC-17|ADULT)/.test(g);}
function normalizeKitsu(e){const a=e.attributes||{},t=a.titles||{};return{id:"kitsu-"+e.id,source:"kitsu",title:t.en||a.canonicalTitle||t.en_jp||"Untitled anime",image:a.posterImage?.large||a.posterImage?.original||a.posterImage?.medium||"",episodes:a.episodeCount||null,status:a.status||"current",format:a.showType||"TV",nextAiringEpisode:null,startDate:a.startDate||null};}
export default async function handler(req,res){
 if(String(req.query?.tmdb||'')==='1'){if(req.method!=='GET'){res.setHeader('Allow','GET');return send(res,405,{error:'Method not allowed'});}return tmdbFeed(req,res);}

 if(req.method!=="GET"){res.setHeader("Allow","GET");return send(res,405,{error:"Method not allowed"});}
 const page=Math.max(1,Math.min(100,Number(req.query?.page)||1)),mode=String(req.query?.mode||"popular"),view=String(req.query?.view||"current"),s=current(),seasonal=mode==="seasonal",upcoming=seasonal&&view==="upcoming",sort=mode==="top"?["SCORE_DESC"]:["POPULARITY_DESC"],status=upcoming?"NOT_YET_RELEASED":seasonal?"RELEASING":null;
 const kp=new URLSearchParams({"page[limit]":"20","page[offset]":String((page-1)*20),sort:mode==="top"?"-averageRating":"-userCount"});if(seasonal)kp.set("filter[status]",upcoming?"upcoming":"current");
 const [a,k]=await Promise.allSettled([fetchRetry(ANILIST,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query:QUERY,variables:{page,sort,season:seasonal?s.season:null,year:seasonal?s.year:null,status}})}),fetchRetry(KITSU+"?"+kp,{headers:{Accept:"application/vnd.api+json"}})]);
 const pageData=a.status==="fulfilled"&&!a.value.errors?.length?a.value.data?.Page:null,ani=pageData?.media||[],kits=k.status==="fulfilled"?(k.value.data||[]).filter(safe):[],normalized= kits.map(normalizeKitsu),seen=new Set(ani.map(x=>(x.title?.english||x.title?.romaji||"").toLowerCase())),data=[...ani.map(x=>({id:String(x.id),source:"anilist",title:x.title?.english||x.title?.romaji||"Untitled anime",image:x.coverImage?.extraLarge||x.coverImage?.large||"",episodes:x.episodes||null,status:x.status||"",format:x.format||"TV",nextAiringEpisode:x.nextAiringEpisode||null,startDate:x.startDate||null})),...normalized.filter(x=>!seen.has(x.title.toLowerCase()))];
 if(!pageData&&!kits.length)return send(res,200,{page,mode,anilist:[],mal:[],kitsu:[],data:[],providers:{anilist:"unavailable",kitsu:"unavailable",jikan:"retired"},degraded:true});
 return send(res,200,{page,mode,anilist:ani,mal:[],kitsu:k.status==="fulfilled"?k.value.data||[]:[],data,providers:{anilist:pageData?"ok":"unavailable",kitsu:k.status==="fulfilled"?"ok":"unavailable",jikan:"retired"},totals:{anilist:pageData?.pageInfo?.total||null,kitsu:k.value?.meta?.count||null},hasNext:Boolean(pageData?.pageInfo?.hasNextPage)||(k.status==="fulfilled"&&page*20<Number(k.value?.meta?.count||0)),season:seasonal?s.season:null,year:seasonal?s.year:null});
}