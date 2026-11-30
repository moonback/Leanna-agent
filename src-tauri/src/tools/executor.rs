use std::{fs, net::{IpAddr, ToSocketAddrs}, path::{Component, Path, PathBuf}, time::Duration};
use serde_json::{json, Value};
use crate::core::error::{AppError, AppResult};
use super::{calculator, registry::{descriptor, ToolDescriptor}};

#[derive(Clone, Debug)]
pub struct ToolContext {
    pub allowed_dirs: Vec<String>,
    pub allowed_domains: Vec<String>,
    pub allowed_methods: Vec<String>,
}
#[derive(Debug)]
pub struct ToolExecutionResult { pub value: Value, pub duration_ms: u64 }

fn schema_check(schema:&Value,value:&Value,path:&str)->AppResult<()> {
    let kind=schema.get("type").and_then(Value::as_str).unwrap_or("object");
    let valid=match kind {
        "object"=>value.is_object(),"string"=>value.is_string(),"integer"=>value.as_i64().is_some(),
        "number"=>value.as_f64().is_some_and(f64::is_finite),"boolean"=>value.is_boolean(),"array"=>value.is_array(),"null"=>value.is_null(),_=>false
    };
    if !valid{return Err(AppError::Validation(format!("Paramètre {path}: type {kind} attendu.")))}
    if let Some(s)=value.as_str(){
        if schema.get("minLength").and_then(Value::as_u64).is_some_and(|n|s.chars().count()<n as usize)||schema.get("maxLength").and_then(Value::as_u64).is_some_and(|n|s.chars().count()>n as usize){return Err(AppError::Validation(format!("Paramètre {path}: longueur hors limites.")))}
        if let Some(items)=schema.get("enum").and_then(Value::as_array){if !items.iter().any(|v|v.as_str()==Some(s)){return Err(AppError::Validation(format!("Paramètre {path}: valeur non autorisée.")))}}
    }
    if let Some(n)=value.as_f64(){
        if schema.get("minimum").and_then(Value::as_f64).is_some_and(|m|n<m)||schema.get("maximum").and_then(Value::as_f64).is_some_and(|m|n>m){return Err(AppError::Validation(format!("Paramètre {path}: valeur hors limites.")))}
    }
    if let Some(obj)=value.as_object(){
        let props=schema.get("properties").and_then(Value::as_object);
        if schema.get("additionalProperties")==Some(&Value::Bool(false)) && props.is_some_and(|p|obj.keys().any(|k|!p.contains_key(k))){return Err(AppError::Validation("Paramètre inconnu.".into()))}
        if let Some(required)=schema.get("required").and_then(Value::as_array){for k in required.iter().filter_map(Value::as_str){if !obj.contains_key(k){return Err(AppError::Validation(format!("Paramètre obligatoire manquant : {k}.")))}}}
        for (k,v) in obj {if let Some(s)=props.and_then(|p|p.get(k)){schema_check(s,v,&format!("{path}.{k}"))?}}
        if schema.get("maxProperties").and_then(Value::as_u64).is_some_and(|n|obj.len()>n as usize){return Err(AppError::Validation(format!("Paramètre {path}: trop de propriétés.")))}
    }
    Ok(())
}
pub fn validate_arguments(tool:&ToolDescriptor,args:&Value)->AppResult<()> {schema_check(&tool.parameters,args,"arguments")}

pub fn ensure_no_reparse(path:&Path)->AppResult<()> {
    let mut current=PathBuf::new();
    for component in path.components(){
        current.push(component);
        if current.as_os_str().is_empty(){continue}
        if let Ok(meta)=fs::symlink_metadata(&current){
            let mut bad=meta.file_type().is_symlink();
            #[cfg(windows)] { use std::os::windows::fs::MetadataExt; bad |= (meta.file_attributes() & 0x400)!=0; }
            if bad{return Err(AppError::Validation("Les liens symboliques et jonctions sont interdits.".into()))}
        }
    }
    Ok(())
}
pub(crate) fn safe_target(raw:&str,roots:&[String],for_write:bool)->AppResult<PathBuf>{
    let input=Path::new(raw);
    if input.components().any(|c|matches!(c,Component::ParentDir)) || (input.components().any(|c|matches!(c,Component::Prefix(_))) && !input.is_absolute()){return Err(AppError::Validation("Chemin interdit (.. ou préfixe relatif).".into()))}
    #[cfg(windows)] if raw.starts_with("\\\\?\\") || raw.starts_with("\\\\.\\") {return Err(AppError::Validation("Préfixe de chemin Windows interdit.".into()))}
    if roots.is_empty(){return Err(AppError::Validation("Aucun dossier autorisé pour cet agent.".into()))}
    for root in roots {
        ensure_no_reparse(Path::new(root))?;
        let root_path=fs::canonicalize(root).map_err(|_|AppError::Validation("Un dossier autorisé est introuvable.".into()))?;
        ensure_no_reparse(&root_path)?;
        let candidate=if input.is_absolute(){input.to_path_buf()}else{root_path.join(input)};
        ensure_no_reparse(&candidate)?;
        let check=if for_write {
            let parent=candidate.parent().ok_or_else(||AppError::Validation("Chemin de destination invalide.".into()))?;
            fs::canonicalize(parent).map_err(|_|AppError::Validation("Le dossier parent n'existe pas.".into()))?
        }else{fs::canonicalize(&candidate).map_err(|_|AppError::Validation("Fichier ou dossier introuvable.".into()))?};
        ensure_no_reparse(&check)?;
        if !check.starts_with(&root_path){continue}
        if for_write {
            if candidate.exists(){ensure_no_reparse(&candidate)?;if !candidate.is_file(){return Err(AppError::Validation("La destination doit être un fichier.".into()))}}
            return Ok(candidate)
        }
        ensure_no_reparse(&check)?;
        return Ok(check)
    }
    Err(AppError::Validation("Chemin en dehors des dossiers autorisés.".into()))
}
fn file_reader(args:&Value,ctx:&ToolContext)->AppResult<Value>{
    let path=safe_target(args["path"].as_str().unwrap_or_default(),&ctx.allowed_dirs,false)?;
    if !path.is_file(){return Err(AppError::Validation("La cible n'est pas un fichier.".into()))}
    let meta=fs::metadata(&path)?;if meta.len()>1_048_576{return Err(AppError::Validation("Fichier trop volumineux (1 Mio max).".into()))}
    let bytes=fs::read(path)?;let text=String::from_utf8(bytes).map_err(|_|AppError::Validation("Le fichier n'est pas du texte UTF-8.".into()))?;
    Ok(json!({"content":text}))
}
fn file_writer(args:&Value,ctx:&ToolContext)->AppResult<Value>{
    let path=safe_target(args["path"].as_str().unwrap_or_default(),&ctx.allowed_dirs,true)?;
    let content=args["content"].as_str().unwrap_or_default();if content.len()>1_048_576{return Err(AppError::Validation("Contenu trop volumineux.".into()))}
    let operation=args.get("operation").and_then(Value::as_str).unwrap_or(if path.exists(){"modify"}else{"create"});
    match operation{
        "create"=>{use std::io::Write;let mut file=fs::OpenOptions::new().write(true).create_new(true).open(&path).map_err(|e|if e.kind()==std::io::ErrorKind::AlreadyExists{AppError::Validation("La destination existe déjà.".into())}else{e.into()})?;file.write_all(content.as_bytes())?;},
        "modify"=>{if !path.is_file(){return Err(AppError::Validation("Le fichier à modifier n'existe pas.".into()))}let mut file=fs::OpenOptions::new().write(true).truncate(true).open(&path)?;use std::io::Write;file.write_all(content.as_bytes())?;},
        _=>return Err(AppError::Validation("Opération de fichier invalide.".into()))
    }
    Ok(json!({"written":true,"operation":operation,"bytes":content.len()}))
}
pub fn explorer_list(raw:&str,roots:&[String])->AppResult<Value>{
    let path=safe_target(raw,roots,false)?;
    if !path.is_dir(){return Err(AppError::Validation("La cible n'est pas un dossier.".into()))}
    let mut entries=Vec::new();
    for item in fs::read_dir(&path)?.take(200){
        let entry=item?;let child=entry.path();let meta=fs::symlink_metadata(&child)?;
        let mut blocked=meta.file_type().is_symlink();
        #[cfg(windows)] {use std::os::windows::fs::MetadataExt;blocked|=(meta.file_attributes()&0x400)!=0;}
        if blocked {continue}
        let name=entry.file_name().to_string_lossy().to_string();
        entries.push(json!({"name":name,"kind":if meta.is_dir(){"directory"}else if meta.is_file(){"file"}else{"other"},"size":if meta.is_file(){meta.len()}else{0}}));
    }
    entries.sort_by(|a,b|{
        let ad=a["kind"]=="directory";let bd=b["kind"]=="directory";
        bd.cmp(&ad).then_with(||a["name"].as_str().unwrap_or("").to_lowercase().cmp(&b["name"].as_str().unwrap_or("").to_lowercase()))
    });
    Ok(json!({"path":path.to_string_lossy(),"entries":entries,"truncated":fs::read_dir(&path)?.count()>200}))
}
pub fn explorer_preview(raw:&str,roots:&[String])->AppResult<Value>{
    let path=safe_target(raw,roots,false)?;
    if !path.is_file(){return Err(AppError::Validation("La cible n'est pas un fichier.".into()))}
    let ext=path.extension().and_then(|v|v.to_str()).unwrap_or("").to_ascii_lowercase();
    let supported=["txt","md","markdown","json","toml","yaml","yml","xml","csv","log","rs","ts","tsx","js","jsx","css","html","py","sql","sh","ps1","c","cpp","h","hpp","java","go","kt","swift","vue","svelte","ini","conf","env.example"];
    if !supported.contains(&ext.as_str()){return Err(AppError::Validation("Aperçu indisponible pour ce type de fichier.".into()))}
    let meta=fs::metadata(&path)?;
    if meta.len()>262_144{return Err(AppError::Validation("Fichier trop volumineux pour l'aperçu (256 Kio max).".into()))}
    let bytes=fs::read(&path)?;
    let content=String::from_utf8(bytes).map_err(|_|AppError::Validation("Le fichier n'est pas un texte UTF-8.".into()))?;
    Ok(json!({"name":path.file_name().unwrap_or_default().to_string_lossy(),"content":content,"size":meta.len(),"extension":ext}))
}
fn file_deleter(args:&Value,ctx:&ToolContext)->AppResult<Value>{
    let path=safe_target(args["path"].as_str().unwrap_or_default(),&ctx.allowed_dirs,false)?;
    if !path.is_file(){return Err(AppError::Validation("Seuls les fichiers peuvent être supprimés.".into()))}
    fs::remove_file(&path)?;
    Ok(json!({"deleted":true}))
}
fn directory_listing(args:&Value,ctx:&ToolContext)->AppResult<Value>{
    let path=safe_target(args["path"].as_str().unwrap_or_default(),&ctx.allowed_dirs,false)?;
    if !path.is_dir(){return Err(AppError::Validation("La cible n'est pas un dossier.".into()))}
    let mut entries=Vec::new();
    for entry in fs::read_dir(path)?.take(200){let e=entry?;let p=e.path();let meta=fs::symlink_metadata(&p)?;let mut blocked=meta.file_type().is_symlink();
        #[cfg(windows)] {use std::os::windows::fs::MetadataExt;blocked|=(meta.file_attributes()&0x400)!=0;}
        entries.push(json!({"name":e.file_name().to_string_lossy(),"kind":if blocked{"link"}else if meta.is_dir(){"directory"}else{"file"},"size":if meta.is_file(){meta.len()}else{0}}));
    }
    Ok(json!({"entries":entries}))
}
fn text_search(args:&Value,ctx:&ToolContext)->AppResult<Value>{
    let root=safe_target(args["path"].as_str().unwrap_or_default(),&ctx.allowed_dirs,false)?;
    if !root.is_dir(){return Err(AppError::Validation("La cible n'est pas un dossier.".into()))}
    let query=args["query"].as_str().unwrap_or_default();let max=args["max_results"].as_u64().unwrap_or(20).min(100) as usize;
    let mut stack=vec![(root,0usize)];let mut matches=Vec::new();let mut scanned=0usize;let mut visited_dirs=0usize;let mut total_bytes=0u64;
    while let Some((dir,depth))=stack.pop(){if depth>8||matches.len()>=max||scanned>=1000||visited_dirs>=500||total_bytes>=20*1024*1024{continue}
        visited_dirs+=1;
        for item in fs::read_dir(dir)?{let e=item?;let p=e.path();let m=fs::symlink_metadata(&p)?;let mut link=m.file_type().is_symlink();
            #[cfg(windows)] {use std::os::windows::fs::MetadataExt;link|=(m.file_attributes()&0x400)!=0;}
            if link{continue} if m.is_dir(){stack.push((p,depth+1));continue} if !m.is_file()||m.len()>1_048_576||total_bytes+m.len()>20*1024*1024{continue}
            scanned+=1;total_bytes+=m.len();if let Ok(s)=fs::read_to_string(&p){for (i,line) in s.lines().enumerate(){if line.contains(query){matches.push(json!({"path":p.to_string_lossy(),"line":i+1,"text":line.chars().take(500).collect::<String>()}));if matches.len()>=max{break}}}}
        }
    } Ok(json!({"matches":matches,"filesScanned":scanned}))
}
fn is_public(ip:IpAddr)->bool{match ip{
    IpAddr::V4(v)=>!(v.is_private()||v.is_loopback()||v.is_link_local()||v.is_broadcast()||v.is_unspecified()||v.is_multicast()||v.octets()[0]==0||v.octets()[0]>=224||v.octets()[0]==100&& (64..=127).contains(&v.octets()[1])||v.octets()[0]==192&&v.octets()[1]==0&&v.octets()[2]==0||v.octets()[0]==192&&v.octets()[1]==88&&v.octets()[2]==99||v.octets()[0]==192&&v.octets()[1]==0&&v.octets()[2]==2||v.octets()[0]==198&&(v.octets()[1]==18||v.octets()[1]==19||v.octets()[1]==51&&v.octets()[2]==100)||v.octets()[0]==203&&v.octets()[1]==0&&v.octets()[2]==113),
    IpAddr::V6(v)=>{let s=v.segments();(s[0]&0xe000)==0x2000&&!(s[0]==0x2001&&(s[1]<=0x01ff||s[1]==0x0db8))&&s[0]!=0x2002&&!(s[0]==0x3fff&&(s[1]&0xf000)==0)&&!v.to_ipv4_mapped().is_some_and(|v4|!is_public(IpAddr::V4(v4)))}
}}
async fn http_request(args:&Value,ctx:&ToolContext)->AppResult<Value>{
    let url=reqwest::Url::parse(args["url"].as_str().unwrap_or_default()).map_err(|_|AppError::Validation("URL invalide.".into()))?;
    if !matches!(url.scheme(),"http"|"https")||url.username()!=""||url.password().is_some(){return Err(AppError::Validation("Seules les URL HTTP(S) sans identifiants sont acceptées.".into()))}
    let host=url.host_str().ok_or_else(||AppError::Validation("Hôte manquant.".into()))?.to_ascii_lowercase();
    if host=="localhost"||host.ends_with(".localhost")||host.parse::<IpAddr>().is_ok()||!ctx.allowed_domains.iter().any(|entry|{
        let entry=entry.trim().to_ascii_lowercase();
        if let Some(domain)=entry.strip_prefix("*."){host.ends_with(&format!(".{domain}"))}else{host==entry}
    }){return Err(AppError::Validation("Domaine non autorisé pour cet agent.".into()))}
    let method=args["method"].as_str().unwrap_or("GET").to_uppercase();
    if !ctx.allowed_methods.iter().any(|m|m.eq_ignore_ascii_case(&method)){return Err(AppError::Validation("Méthode HTTP non autorisée.".into()))}
    let port=url.port_or_known_default().filter(|p|*p>0).ok_or_else(||AppError::Validation("Port invalide.".into()))?;
    let addresses=tokio::task::spawn_blocking({let host=host.clone();move|| (host.as_str(),port).to_socket_addrs().map(|a|a.collect::<Vec<_>>())}).await.map_err(|_|AppError::Validation("Résolution DNS impossible.".into()))?.map_err(|_|AppError::Validation("Résolution DNS impossible.".into()))?;
    if addresses.is_empty()||addresses.iter().any(|a|!is_public(a.ip())){return Err(AppError::Validation("Adresse IP privée, locale ou réservée bloquée.".into()))}
    let client=reqwest::Client::builder().no_proxy().redirect(reqwest::redirect::Policy::none()).connect_timeout(Duration::from_secs(5)).timeout(Duration::from_secs(15)).resolve_to_addrs(&host,&addresses).build().map_err(|_|AppError::Validation("Client HTTP indisponible.".into()))?;
    let method=reqwest::Method::from_bytes(method.as_bytes()).map_err(|_|AppError::Validation("Méthode HTTP invalide.".into()))?;
    let mut request=client.request(method,url);
    if let Some(headers)=args["headers"].as_object(){for(k,v)in headers{if ["host","cookie","authorization","proxy-authorization","connection","transfer-encoding","content-length","proxy-connection","upgrade","te","trailer","expect"].contains(&k.to_ascii_lowercase().as_str()){return Err(AppError::Validation("En-tête HTTP sensible interdit.".into()))}let value=v.as_str().ok_or_else(||AppError::Validation("Les en-têtes doivent être des chaînes.".into()))?;if value.len()>8192{return Err(AppError::Validation("En-tête HTTP trop volumineux.".into()))}request=request.header(k.as_str(),value);}}
    if let Some(body)=args["body"].as_str(){request=request.body(body.to_string());}
    let mut response=request.send().await.map_err(|_|AppError::Validation("La requête HTTP a échoué.".into()))?;
    let status=response.status().as_u16();let mut bytes=Vec::new();
    while let Some(chunk)=response.chunk().await.map_err(|_|AppError::Validation("Lecture de la réponse HTTP impossible.".into()))?{if bytes.len()+chunk.len()>1_048_576{return Err(AppError::Validation("Réponse HTTP trop volumineuse (1 Mio max).".into()))}bytes.extend_from_slice(&chunk);}
    let body=String::from_utf8_lossy(&bytes).to_string();Ok(json!({"status":status,"body":body,"truncated":false}))
}

async fn playwright_session(args:&Value,ctx:&ToolContext,interactive:bool,search:bool)->AppResult<Value>{
    use tokio::io::AsyncWriteExt;
    use std::process::Stdio;
    let url=args["url"].as_str().unwrap_or("");
    let host=if search {"html.duckduckgo.com".to_string()} else {
      let parsed=reqwest::Url::parse(url).map_err(|_|AppError::Validation("URL invalide.".into()))?;
      if !matches!(parsed.scheme(),"http"|"https")||parsed.username()!=""||parsed.password().is_some(){return Err(AppError::Validation("URL HTTP(S) sans identifiants requise.".into()))}
      parsed.host_str().unwrap_or_default().to_ascii_lowercase()
    };
    let mut domains=ctx.allowed_domains.clone();if search{domains.push("html.duckduckgo.com".into());}
    if host=="localhost"||host.ends_with(".localhost")||host.parse::<IpAddr>().is_ok()||!domains.iter().any(|entry|{let e=entry.to_ascii_lowercase();if let Some(d)=e.strip_prefix("*."){host.ends_with(&format!(".{d}"))}else{host==e}}){return Err(AppError::Validation("Domaine non autorisé pour cet agent.".into()))}
    let port=if search {443} else {reqwest::Url::parse(url).ok().and_then(|u|u.port_or_known_default()).unwrap_or(443)};
    let addresses=tokio::task::spawn_blocking({let host=host.clone();move|| (host.as_str(),port).to_socket_addrs().map(|a|a.collect::<Vec<_>>())}).await.map_err(|_|AppError::Validation("Résolution DNS impossible.".into()))?.map_err(|_|AppError::Validation("Résolution DNS impossible.".into()))?;
    if addresses.is_empty()||addresses.iter().any(|a|!is_public(a.ip())){return Err(AppError::Validation("Adresse IP privée ou réservée bloquée.".into()))}
    let actions=if search {vec![json!({"type":"search","query":args["query"]})]} else if interactive {args["actions"].as_array().cloned().ok_or_else(||AppError::Validation("Actions navigateur invalides.".into()))?} else {vec![json!({"type":"goto","url":url}),json!({"type":"read"})]};
    if actions.len()>20{return Err(AppError::Validation("20 actions maximum par session.".into()))}
    let dev_script=std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent().unwrap_or(std::path::Path::new(".")).join("scripts").join("browser.cjs");
    let resource_script=std::env::current_exe().ok().and_then(|p|p.parent().map(|d|d.join("resources").join("scripts").join("browser.cjs")));
    let script=resource_script.filter(|p|p.is_file()).unwrap_or(dev_script);
    if !script.is_file(){return Err(AppError::NotConfigured("Script Playwright absent. Installez les ressources navigateur et Playwright.".into()))}
    super::browser::validate_action_batch(&actions,interactive)?;
    let mut child=tokio::process::Command::new("node").arg(script).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).kill_on_drop(true).spawn().map_err(|_|AppError::NotConfigured("Node.js/Playwright indisponible. Installez Node.js et les navigateurs Playwright.".into()))?;
    let payload=json!({"allowedDomains":domains,"actions":actions});
    let input=serde_json::to_vec(&payload).map_err(|_|AppError::Validation("Paramètres navigateur invalides.".into()))?;
    if input.len()>65536{return Err(AppError::Validation("Requête navigateur trop volumineuse.".into()))}
    if let Some(mut stdin)=child.stdin.take(){stdin.write_all(&input).await?;}
    let output=tokio::time::timeout(Duration::from_secs(60),child.wait_with_output()).await.map_err(|_|AppError::Validation("Délai Playwright dépassé.".into()))?.map_err(AppError::Io)?;
    if !output.status.success(){let message=String::from_utf8_lossy(&output.stderr);return Err(AppError::Validation(format!("Playwright : {}",message.chars().take(500).collect::<String>())))}
    if output.stdout.len()>524288{return Err(AppError::Validation("Réponse Playwright trop volumineuse.".into()))}
    serde_json::from_slice(&output.stdout).map_err(|_|AppError::Validation("Réponse Playwright invalide.".into()))
}

pub async fn execute_tool(id:&str,args:&Value,ctx:&ToolContext)->AppResult<ToolExecutionResult>{
    let tool=descriptor(id).ok_or_else(||AppError::NotFound("Outil inconnu.".into()))?;validate_arguments(&tool,args)?;
    let start=std::time::Instant::now();
    let value=match id{
      "file_reader"=>file_reader(args,ctx)?,"file_writer"=>file_writer(args,ctx)?,"file_deleter"=>file_deleter(args,ctx)?,
      "directory_listing"=>directory_listing(args,ctx)?,"text_search"=>text_search(args,ctx)?,
      "calculator"=>json!({"result":calculator::calculate(args["expression"].as_str().unwrap_or_default())?}),
      "date_time"=>json!({"utc":chrono::Utc::now().to_rfc3339(),"unixMs":chrono::Utc::now().timestamp_millis()}),
      "http_request"=>http_request(args,ctx).await?,
      "browser_search"=>playwright_session(args,ctx,false,true).await?,
      "browser_read"=>playwright_session(args,ctx,false,false).await?,
      "browser_interact"=>playwright_session(args,ctx,true,false).await?,_=>return Err(AppError::NotFound("Outil inconnu.".into()))
    };
    Ok(ToolExecutionResult{value,duration_ms:start.elapsed().as_millis() as u64})
}

#[cfg(test)]
mod tests {
 use super::*;
 #[test] fn rejects_private_and_loopback_addresses(){
  for ip in ["127.0.0.1","10.0.0.1","100.64.0.1","172.16.0.1","192.0.0.8","192.88.99.1","192.168.1.1","198.18.0.1","169.254.169.254","::1","fc00::1","fe80::1","2001:db8::1","2001:100::1","2002::1","3fff::1"] {
   assert!(!is_public(ip.parse().unwrap()),"{ip} should be blocked");
  }
  assert!(is_public("1.1.1.1".parse().unwrap()));
 }
 #[test] fn validates_registry_arguments(){
  let tool=descriptor("calculator").unwrap();
  assert!(validate_arguments(&tool,&json!({"expression":"1+2"})).is_ok());
  assert!(validate_arguments(&tool,&json!({"expression":"1+2","shell":"whoami"})).is_err());
  assert!(validate_arguments(&tool,&json!({})).is_err());
  let writer=descriptor("file_writer").unwrap();
  assert!(validate_arguments(&writer,&json!({"path":"note.txt","content":"x"})).is_err());
  assert!(validate_arguments(&writer,&json!({"path":"note.txt","content":"x","operation":"create"})).is_ok());
 }
 #[test] fn rejects_parent_paths_and_symlinks(){
  let dir=std::env::temp_dir().join(format!("leanna-tool-test-{}",uuid::Uuid::new_v4()));
  fs::create_dir_all(&dir).unwrap();
  let root=dir.to_string_lossy().to_string();
  assert!(safe_target("../outside",&[root.clone()],false).is_err());
  let target=dir.join("target.txt");fs::write(&target,"safe").unwrap();
  #[cfg(unix)] { std::os::unix::fs::symlink(&target,dir.join("link.txt")).unwrap(); assert!(safe_target("link.txt",&[root.clone()],false).is_err()); }
  assert!(safe_target("target.txt",&[root],false).is_ok());
  let _=fs::remove_dir_all(dir);
 }
 #[test] fn registry_exposes_eleven_tools(){
  assert_eq!(super::super::registry::registry().len(),11);
 }
}

#[cfg(test)]
mod explorer_tests {
 use super::*;
 #[test]
 fn explorer_lists_only_the_allowed_root(){
  let dir=tempfile::tempdir().unwrap();
  std::fs::write(dir.path().join("notes.md"),"hello").unwrap();
  let roots=vec![dir.path().to_string_lossy().to_string()];
  let listing=explorer_list(roots[0].as_str(),&roots).unwrap();
  assert_eq!(listing["entries"].as_array().unwrap().len(),1);
  assert_eq!(listing["entries"][0]["name"],"notes.md");
 }
 #[test]
 fn explorer_rejects_paths_outside_the_allowlist(){
  let allowed=tempfile::tempdir().unwrap();
  let outside=tempfile::tempdir().unwrap();
  std::fs::write(outside.path().join("secret.txt"),"secret").unwrap();
  let roots=vec![allowed.path().to_string_lossy().to_string()];
  assert!(explorer_preview(outside.path().join("secret.txt").to_str().unwrap(),&roots).is_err());
 }
 #[test]
 fn file_deleter_removes_only_an_existing_file_in_an_allowed_root(){
  let dir=tempfile::tempdir().unwrap();
  let target=dir.path().join("remove.txt");
  std::fs::write(&target,"data").unwrap();
  let roots=vec![dir.path().to_string_lossy().to_string()];
  let ctx=ToolContext{allowed_dirs:roots,allowed_domains:vec![],allowed_methods:vec![]};
  let result=file_deleter(&json!({"path":target.to_string_lossy()}),&ctx).unwrap();
  assert_eq!(result["deleted"],true);
  assert!(!target.exists());
  assert!(file_deleter(&json!({"path":dir.path().to_string_lossy()}),&ctx).is_err());
 }
 #[test]
 fn explorer_preview_rejects_unsupported_and_oversized_files(){
  let dir=tempfile::tempdir().unwrap();
  let roots=vec![dir.path().to_string_lossy().to_string()];
  std::fs::write(dir.path().join("image.exe"),"not a preview").unwrap();
  assert!(explorer_preview(dir.path().join("image.exe").to_str().unwrap(),&roots).is_err());
  std::fs::write(dir.path().join("large.txt"),vec![b'a';262_145]).unwrap();
  assert!(explorer_preview(dir.path().join("large.txt").to_str().unwrap(),&roots).is_err());
 }
}
