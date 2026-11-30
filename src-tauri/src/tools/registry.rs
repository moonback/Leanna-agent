use serde::Serialize;
use serde_json::{json, Value};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all="camelCase")]
pub struct ToolDescriptor {
    pub id: &'static str, pub name: &'static str, pub description: &'static str,
    pub parameters: Value, pub permissions: &'static [&'static str],
    pub risk_level: &'static str, pub timeout_ms: u64, pub enabled: bool,
}
#[derive(Debug, Clone, Serialize)]
pub struct ToolFunction { pub name: &'static str, pub description: &'static str, pub parameters: Value }
#[derive(Debug, Clone, Serialize)]
pub struct ToolDefinition { #[serde(rename="type")] pub kind: &'static str, pub function: ToolFunction }

fn schema(properties: Value, required: &[&str]) -> Value {
    json!({"type":"object","properties":properties,"required":required,"additionalProperties":false})
}
pub fn registry() -> Vec<ToolDescriptor> {
    vec![
      ToolDescriptor{id:"file_reader",name:"File Reader",description:"Lit un fichier texte situé dans un dossier autorisé.",parameters:schema(json!({"path":{"type":"string","minLength":1,"maxLength":4096}}),&["path"]),permissions:&["fs_read"],risk_level:"low",timeout_ms:5000,enabled:true},
      ToolDescriptor{id:"file_writer",name:"File Writer",description:"Crée un fichier ou modifie un fichier existant selon l’opération explicitement demandée.",parameters:schema(json!({"path":{"type":"string","minLength":1,"maxLength":4096},"content":{"type":"string","maxLength":1048576},"operation":{"type":"string","enum":["create","modify"]}}),&["path","content","operation"]),permissions:&["fs_write"],risk_level:"medium",timeout_ms:10000,enabled:true},
      ToolDescriptor{id:"file_deleter",name:"File Deleter",description:"Supprime un fichier existant dans un dossier autorisé (opération à risque élevé).",parameters:schema(json!({"path":{"type":"string","minLength":1,"maxLength":4096}}),&["path"]),permissions:&["fs_delete"],risk_level:"high",timeout_ms:5000,enabled:true},
      ToolDescriptor{id:"directory_listing",name:"Directory Listing",description:"Liste les entrées directes d'un dossier autorisé sans suivre les liens symboliques.",parameters:schema(json!({"path":{"type":"string","minLength":1,"maxLength":4096}}),&["path"]),permissions:&["fs_read"],risk_level:"low",timeout_ms:5000,enabled:true},
      ToolDescriptor{id:"text_search",name:"Text Search",description:"Recherche du texte dans les fichiers d'un dossier autorisé.",parameters:schema(json!({"path":{"type":"string","minLength":1,"maxLength":4096},"query":{"type":"string","minLength":1,"maxLength":1000},"max_results":{"type":"integer","minimum":1,"maximum":100}}),&["path","query"]),permissions:&["fs_read"],risk_level:"low",timeout_ms:5000,enabled:true},
      ToolDescriptor{id:"calculator",name:"Calculator",description:"Évalue une expression arithmétique avec un analyseur sûr, sans eval.",parameters:schema(json!({"expression":{"type":"string","minLength":1,"maxLength":2048}}),&["expression"]),permissions:&[],risk_level:"low",timeout_ms:1000,enabled:true},
      ToolDescriptor{id:"date_time",name:"Date & Time",description:"Renvoie la date et l'heure actuelles en UTC.",parameters:schema(json!({}),&[]),permissions:&[],risk_level:"low",timeout_ms:1000,enabled:true},
      ToolDescriptor{id:"browser_search",name:"Browser Search",description:"Recherche sur le Web et renvoie des résultats avec titre, URL et extrait.",parameters:schema(json!({"query":{"type":"string","minLength":2,"maxLength":500}}),&["query"]),permissions:&["network"],risk_level:"low",timeout_ms:30000,enabled:true},
      ToolDescriptor{id:"browser_read",name:"Browser Read",description:"Ouvre une page web autorisée avec Playwright et extrait son titre, son texte et ses liens.",parameters:schema(json!({"url":{"type":"string","minLength":8,"maxLength":4096}}),&["url"]),permissions:&["network"],risk_level:"low",timeout_ms:30000,enabled:true},
      ToolDescriptor{id:"browser_interact",name:"Browser Interact",description:"Interagit avec un site autorisé via Playwright (clic, saisie, défilement). Les interactions nécessitent une approbation en mode sensible.",parameters:schema(json!({"url":{"type":"string","minLength":8,"maxLength":4096},"actions":{"type":"array","maxItems":20}}),&["url","actions"]),permissions:&["network"],risk_level:"high",timeout_ms:60000,enabled:true},
      ToolDescriptor{id:"http_request",name:"HTTP Request",description:"Effectue une requête HTTP vers un domaine explicitement autorisé.",parameters:schema(json!({"url":{"type":"string","minLength":8,"maxLength":4096},"method":{"type":"string","enum":["GET","POST","PUT","PATCH","DELETE"]},"headers":{"type":"object","maxProperties":20},"body":{"type":"string","maxLength":65536}}),&["url","method"]),permissions:&["network"],risk_level:"high",timeout_ms:15000,enabled:true},
    ]
}
pub fn descriptor(id:&str)->Option<ToolDescriptor>{registry().into_iter().find(|t|t.id==id)}
pub fn tool_definitions(enabled:&[String])->Vec<ToolDefinition>{
    registry().into_iter().filter(|d|d.enabled&&enabled.iter().any(|id|id.as_str()==d.id)).map(|d|ToolDefinition{kind:"function",function:ToolFunction{name:d.id,description:d.description,parameters:d.parameters}}).collect()
}
