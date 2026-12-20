/**
 * Patch live Apli Chat: Pausar Flujo toggles channel-wide bot pause.
 */
import fs from 'fs';

const files = [
  'C:/Users/Marihuana/Downloads/Apli Chat/dist/assets/index-DwFReim7-catselect.js',
  'C:/Users/Marihuana/Downloads/Apli Chat/dist/assets/index-DwFReim7.js',
];

const MARK = '__apliToggleChannelFlow';

const helper = `window.${MARK}=async function(){try{var auth=null;try{auth=JSON.parse(localStorage.getItem("crm_auth")||"null")}catch(e){}var token=auth&&auth.token;var companyId=(auth&&auth.company&&auth.company.id)||(auth&&auth.user&&auth.user.company_id)||"";var slotId=localStorage.getItem("activeSlotId")||"slot-1";var ch=localStorage.getItem("activeIntegrationKey")||localStorage.getItem("integrationSelectedKey")||"whatsapp";try{var u=new URL(location.href);ch=u.searchParams.get("integrationSelectedKey")||ch}catch(e){}var headers={"Content-Type":"application/json","x-slot-id":slotId};if(token)headers.Authorization="Bearer "+token;if(companyId)headers["x-company-id"]=String(companyId);var API="https://iconos-crm-backend-678007643078.southamerica-east1.run.app/api";var st=await fetch(API+"/bot/flow-pause?channel="+encodeURIComponent(ch),{headers:headers});var cur=await st.json().catch(function(){return{}});var nextPaused=!cur.paused;var label=String(ch);var msg=nextPaused?"¿Pausar el flujo del bot en TODOS los chats de "+label+"?\\nNo se enviarán interacciones al ERP/PIX en esta red.":"¿Reanudar el flujo del bot en TODOS los chats de "+label+"?";if(!window.confirm(msg))return;var res=await fetch(API+"/bot/flow-pause",{method:"POST",headers:headers,body:JSON.stringify({channel:ch,paused:nextPaused})});var data=await res.json().catch(function(){return{}});if(!res.ok){alert(data.error||"No se pudo actualizar el flujo");return}try{window.dispatchEvent(new CustomEvent("apli_refresh_conversations"))}catch(e){}alert(data.paused?"Flujo pausado en "+label+" ("+(data.usersUpdated||0)+" chats).":"Flujo reanudado en "+label+" ("+(data.usersUpdated||0)+" chats).")}catch(e){console.error(e);alert("Error al pausar/reanudar el flujo")}};`;

for (const file of files) {
  if (!fs.existsSync(file)) {
    console.log('missing', file);
    continue;
  }
  let src = fs.readFileSync(file, 'utf8');
  let changed = false;

  if (!src.includes(`window.${MARK}`)) {
    src = helper + src;
    changed = true;
    console.log('helper', file);
  }

  const flex =
    /n\.jsxs\("button",\{onClick:\(\)=>rn\(!1\),className:"w-full px-4 py-3 text-left [^"]+",children:\[n\.jsx\([^,]+,\{className:"[^"]+"\}\),"Pausar Flujo"\]\}\)/;

  if (src.includes(`${MARK}()`) && src.includes('Pausar Flujo') && /onClick:async\(\)=>\{rn\(!1\);await window\.__apliToggleChannelFlow/.test(src)) {
    console.log('already wired', file);
  } else if (flex.test(src)) {
    src = src.replace(
      flex,
      `n.jsxs("button",{onClick:async()=>{rn(!1);await window.${MARK}()},className:"w-full px-4 py-3 text-left text-white/90 hover:bg-[#252524] flex items-center gap-3 text-sm transition-colors",children:[n.jsx(Kc,{className:"w-5 h-5 text-white/70"}),"Pausar Flujo"]})`
    );
    changed = true;
    console.log('patched btn', file);
  } else {
    console.log('WARN not found', file);
    const i = src.indexOf('"Pausar Flujo"');
    if (i >= 0) console.log(src.slice(i - 250, i + 30));
  }

  if (changed) fs.writeFileSync(file, src);
}
console.log('done');
