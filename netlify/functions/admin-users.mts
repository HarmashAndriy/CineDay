import { createClient } from "@supabase/supabase-js";
import type { Config } from "@netlify/functions";
import { isAdminConfigured, isAdminTokenValid } from "../../server/analytics-store";

const headers = { "Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store, private" };

export default async function adminUsers(request: Request) {
  if (request.method !== "GET" && request.method !== "DELETE") return new Response(JSON.stringify({error:"Method not allowed"}),{status:405,headers:{...headers,Allow:"GET, DELETE"}});
  if (!isAdminConfigured()) return new Response(JSON.stringify({error:"The admin password has not been configured yet."}),{status:503,headers});
  if (!isAdminTokenValid(request.headers.get("authorization"))) return new Response(JSON.stringify({error:"Incorrect admin password."}),{status:401,headers});
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return new Response(JSON.stringify({error:"Add SUPABASE_SECRET_KEY in Netlify to enable the user list."}),{status:503,headers});
  try {
    const supabase = createClient(url,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
    if (request.method === "DELETE") {
      const body = await request.json().catch(() => null) as {userId?:unknown;email?:unknown} | null;
      const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
      const confirmationEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId) || !confirmationEmail) return new Response(JSON.stringify({error:"A valid user and confirmation email are required."}),{status:400,headers});
      const {data:target,error:lookupError} = await supabase.auth.admin.getUserById(userId);
      if (lookupError || !target.user) return new Response(JSON.stringify({error:"That user no longer exists."}),{status:404,headers});
      if ((target.user.email || "").toLowerCase() !== confirmationEmail) return new Response(JSON.stringify({error:"The confirmation email does not match this user."}),{status:400,headers});
      const {error:deleteError} = await supabase.auth.admin.deleteUser(userId);
      if (deleteError) throw deleteError;
      return new Response(JSON.stringify({deleted:true,userId,email:target.user.email || confirmationEmail}),{status:200,headers});
    }
    const [{data:authData,error:authError},{data:states,error:statesError}] = await Promise.all([supabase.auth.admin.listUsers({page:1,perPage:200}),supabase.from("user_app_state").select("user_id,preferences,schedule,added,tasks,updated_at")]);
    if (authError) throw authError; if (statesError) throw statesError;
    const stateByUser = new Map((states || []).map(state => [state.user_id,state]));
    const sevenDaysAgo = Date.now() - 7 * 86400000;
    const users = authData.users.map(user => {
      const state = stateByUser.get(user.id);
      const preferences = state?.preferences && typeof state.preferences === "object" ? state.preferences as Record<string,unknown> : {};
      const schedule = Array.isArray(state?.schedule) ? state.schedule : [];
      const added = Array.isArray(state?.added) ? state.added : [];
      const tasks = Array.isArray(state?.tasks) ? state.tasks : [];
      return {id:user.id,email:user.email || "No email",name:typeof preferences.name === "string" ? preferences.name : "",programme:typeof preferences.programme === "string" ? preferences.programme : "",university:typeof preferences.university === "string" ? preferences.university : "",language:typeof preferences.language === "string" ? preferences.language : "en",scheduleCount:schedule.length,deadlineCount:added.length+tasks.length,onboardingComplete:preferences.onboardingComplete===true,createdAt:user.created_at,lastSignInAt:user.last_sign_in_at || null,stateUpdatedAt:state?.updated_at || null};
    }).sort((left,right) => right.createdAt.localeCompare(left.createdAt));
    return new Response(JSON.stringify({generatedAt:new Date().toISOString(),summary:{totalUsers:users.length,signedIn7d:users.filter(user => user.lastSignInAt && new Date(user.lastSignInAt).getTime()>=sevenDaysAgo).length,onboarded:users.filter(user => user.onboardingComplete).length,withSchedule:users.filter(user => user.scheduleCount>0).length,totalClasses:users.reduce((total,user)=>total+user.scheduleCount,0),totalDeadlines:users.reduce((total,user)=>total+user.deadlineCount,0)},users}),{status:200,headers});
  } catch (error) { console.error("Campus admin users failed",error); return new Response(JSON.stringify({error:"The user statistics could not be loaded."}),{status:503,headers}); }
}

export const config: Config = {path:"/api/admin/users",rateLimit:{windowLimit:30,windowSize:60,aggregateBy:["ip","domain"]}};
