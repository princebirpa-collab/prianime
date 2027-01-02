import { isSupabaseConfigured } from "@/lib/supabaseClient";
import { currentUser, getMyWatchProgress, saveWatchProgress } from "@/lib/supabaseSync";
import { getContinueWatching, mergeCloudContinueWatching, stripCloudOnlyContinueWatching } from "@/player/watchHistory";
import { mediaTypeForKind, mergeCloudProgress, snapshotLocalProgress, stripCloudOnlyProgress } from "@/lib/library";
const USER_KEY="pa-cloud-history-user";
function lastUser(){try{return localStorage.getItem(USER_KEY)||""}catch{return""}}
function setLastUser(id){try{id?localStorage.setItem(USER_KEY,id):localStorage.removeItem(USER_KEY)}catch{}}
export function clearCloudHistorySession(){stripCloudOnlyContinueWatching();stripCloudOnlyProgress();setLastUser("");}
let running=null;
export async function syncWatchHistory({push=true,pull=true}={}) {
 if(!isSupabaseConfigured)return{skipped:"not_configured"}; if(running)return running;
 running=(async()=>{try{const user=await currentUser();if(!user){if(lastUser())clearCloudHistorySession();return{skipped:"signed_out"}}
 const prev=lastUser();if(prev&&prev!==user.id){stripCloudOnlyContinueWatching();stripCloudOnlyProgress()}setLastUser(user.id);
 let pulled=0;if(pull){const rows=await getMyWatchProgress();pulled=rows.length;mergeCloudContinueWatching(rows);mergeCloudProgress(rows);}
 let pushed=0,failed=0;if(push){const unique=new Map();for(const r of getContinueWatching()){if((r.type==="movie"||r.type==="tv")&&(Number(r.positionSec)>0||Number(r.durationSec)>0))unique.set("p:"+r.type+":"+r.tmdbId+":"+r.season+":"+r.episode,{media_type:r.type,media_id:String(r.tmdbId),title:r.title,poster_url:r.posterPath,season:r.type==="tv"?r.season:1,episode:r.type==="tv"?r.episode:1,position_seconds:r.positionSec,duration_seconds:r.durationSec});}
 for(const r of snapshotLocalProgress()){const mt=mediaTypeForKind(r.kind);if(r.ref_id!=null&&Number(r.position)>0)unique.set("l:"+mt+":"+r.ref_id+":"+r.season+":"+r.actual_episode,{media_type:mt,media_id:String(r.ref_id),title:r.title,poster_url:r.cover,season:r.season||1,episode:r.actual_episode||r.episode||1,position_seconds:r.position,duration_seconds:r.duration});}
 for(const row of unique.values()){try{const res=await saveWatchProgress(row);if(res?.synced)pushed++;else failed++;}catch{failed++;}}}
 return{user:user.id,pulled,pushed,failed};}finally{running=null}})();return running;
}
let lastPull=0;export async function pullWatchHistoryOnFocus(){if(Date.now()-lastPull<15000)return{skipped:"throttled"};lastPull=Date.now();return syncWatchHistory({push:false,pull:true});}
