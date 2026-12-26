#!/usr/bin/env python3
"""Generate the Spanish CRM workspace from explicitly checked English copy."""
from html.parser import HTMLParser
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'public'
dictionary={
'Deal Meadow — local CRM':'Deal Meadow — CRM local','Skip to content':'Saltar al contenido',
'LOCAL WORKSPACE':'ESPACIO LOCAL','FICTIONAL DATA':'DATOS FICTICIOS','Sign out':'Cerrar sesión',
'This local CRM needs JavaScript to show its fictional opportunities and interactions. Changes are handled by the local server and database.':'Este CRM local necesita JavaScript para mostrar oportunidades e interacciones ficticias. Los cambios se gestionan en el servidor y la base de datos locales.',
'THE CRM WORKSPACE':'EL ESPACIO DE CRM','Workspace':'Espacio','WORKSPACE':'ESPACIO DE TRABAJO','Overview':'Resumen','Pipeline':'Oportunidades','Contacts':'Contactos','Tasks':'Tareas','Quotes':'Cotizaciones','Users':'Usuarios','Settings':'Ajustes',
'Demo workspace':'Espacio de demo','Local database':'Base de datos local','Local demo':'Demo local','Local workspace.':'Espacio local.',
'Fictional data is saved in the local database.':'Los datos ficticios se guardan en la base de datos local.','Refresh':'Actualizar',
'YOUR WORKSPACE / OVERVIEW':'TU ESPACIO / RESUMEN','A clearer view of what’s next':'Una visión más clara de lo que sigue',
'A little more focus for every opportunity.':'Más enfoque para cada oportunidad.','New opportunity':'Nueva oportunidad',
'THE BIG PICTURE':'PANORAMA GENERAL','Pipeline at a glance':'Oportunidades de un vistazo','From':'Desde','To':'Hasta','Apply':'Aplicar',
'Open pipeline':'Oportunidades abiertas','Value of active opportunities':'Valor de oportunidades activas','Won value':'Valor ganado','Value of opportunities won':'Valor de oportunidades ganadas',
'Win rate':'Tasa de cierre','Won ÷ (won + lost)':'Ganadas ÷ (ganadas + perdidas)','YOUR PIPELINE':'TUS OPORTUNIDADES',
'Every stage, in view':'Cada etapa, a la vista','View pipeline':'Ver oportunidades','Follow the progress of your opportunities from first contact to close.':'Sigue tus oportunidades desde el primer contacto hasta el cierre.',
'KEEP TRACK':'SEGUIMIENTO','Recent activity':'Actividad reciente','Your changes will appear here.':'Tus cambios aparecerán aquí.',
'Small steps, thoughtful follow-ups, better relationships.':'Pequeños pasos, seguimiento atento y mejores relaciones.',
'WORKSPACE / PIPELINE':'ESPACIO / OPORTUNIDADES','Opportunities':'Oportunidades','A simple view of the conversations in progress.':'Una vista clara de las conversaciones en curso.',
'SALES PIPELINE':'FLUJO DE VENTAS','All opportunities':'Todas las oportunidades','Search opportunities':'Buscar oportunidades','Filter by stage':'Filtrar por etapa',
'All stages':'Todas las etapas','New':'Nueva','Contacted':'Contactada','Proposal':'Propuesta','Won':'Ganada','Lost':'Perdida','Board':'Tablero','List':'Lista',
'Drag a card or use its stage selector to move an opportunity.':'Arrastra una tarjeta o usa su selector para cambiar de etapa.',
'WORKSPACE / CONTACTS':'ESPACIO / CONTACTOS','People first':'Las personas primero','Keep the people behind every opportunity in one place.':'Reúne en un lugar a las personas detrás de cada oportunidad.',
'Add contact':'Añadir contacto','RELATIONSHIPS':'RELACIONES','Import CSV':'Importar CSV',
'WORKSPACE / TASKS':'ESPACIO / TAREAS','Keep things moving':'Mantén el avance','Give every next step a place to land.':'Dale un lugar a cada próximo paso.',
'Add task':'Añadir tarea','TO-DO LIST':'LISTA DE TAREAS','LOCAL DEMO':'DEMO LOCAL',
'WORKSPACE / QUOTES':'ESPACIO / COTIZACIONES','Make it clear':'Hazlo claro','Draft a simple quote to explore the workflow.':'Crea una cotización sencilla para explorar el flujo de trabajo.',
'New quote':'Nueva cotización','PROPOSALS':'PROPUESTAS','USD · DEMO ONLY':'USD · SOLO DEMO','Quotes are saved locally and can be downloaded as PDF.':'Las cotizaciones se guardan localmente y pueden descargarse en PDF.',
'WORKSPACE / MEMBERS':'ESPACIO / MIEMBROS','People and access':'Personas y acceso','Assign an existing identity to this workspace.':'Asigna una identidad existente a este espacio.',
'Workspace members':'Miembros del espacio','ADMIN ONLY':'SOLO ADMINISTRADOR','Identity subject':'Identificador de identidad','Role':'Rol','Viewer':'Lector','Seller':'Vendedor','Admin':'Administrador',
'Save membership':'Guardar miembro','The identity must already exist in the local identity provider.':'La identidad debe existir previamente en el proveedor de identidad local.',
'WORKSPACE / SETTINGS':'ESPACIO / AJUSTES','Your workspace':'Tu espacio','The current local workspace and access role.':'El espacio local actual y tu rol de acceso.',
'This is a local development environment for fictional data.':'Este es un entorno de desarrollo local para datos ficticios.',
'CRM CONCEPT':'CONCEPTO DE CRM','Made for a more thoughtful workflow.':'Diseñado para un trabajo más atento.',
'PIPELINE / DEMO':'OPORTUNIDADES / DEMO','Opportunity details':'Detalles de oportunidad','Add an opportunity to your local demo workspace.':'Añade una oportunidad a tu espacio local de demo.',
'Opportunity name':'Nombre de la oportunidad','Company':'Empresa','Value (USD)':'Valor (USD)','Stage':'Etapa','Cancel':'Cancelar','Save opportunity':'Guardar oportunidad',
'RELATIONSHIPS / DEMO':'RELACIONES / DEMO','New contact':'Nuevo contacto','Use fictional details in this local demonstration.':'Usa datos ficticios en esta demostración local.',
'Name':'Nombre','Email':'Correo','Save contact':'Guardar contacto','TO-DO / DEMO':'TAREAS / DEMO','New task':'Nueva tarea',
'Add a follow-up to your local list.':'Añade un seguimiento a tu lista local.','Task':'Tarea','Due date':'Fecha límite','Save task':'Guardar tarea',
'PROPOSAL / DEMO':'PROPUESTA / DEMO','Create an illustrative draft. No proposal is sent.':'Crea un borrador ilustrativo. No se envía ninguna propuesta.',
'Quote title':'Título de la cotización','Add line':'Añadir línea','Save quote':'Guardar cotización','OPPORTUNITY / DETAILS':'OPORTUNIDAD / DETALLES',
'Notes and history':'Notas e historial','Add a note':'Añadir nota','Save note':'Guardar nota','Delete opportunity':'Eliminar oportunidad',
'Create workspace':'Crear espacio','Workspace name':'Nombre del espacio',
}
attributes={
 'Select workspace':'Seleccionar espacio','Create workspace':'Crear espacio','Workspace sidebar':'Barra lateral del espacio','Main navigation':'Navegación principal',
 'Pipeline layout':'Vista de oportunidades','Scrollable opportunity board':'Tablero de oportunidades desplazable','Close':'Cerrar','Recent activity':'Actividad reciente',
 'Existing OIDC subject':'Identificador OIDC existente','Search opportunities':'Buscar oportunidades','e.g. Sample Studio':'p. ej., Estudio de ejemplo','e.g. Website refresh':'p. ej., renovación de sitio web','0.00':'0.00',
}
keep={'Deal Meadow','dealmeadow.','CUSTOMER RELATIONSHIP MANAGEMENT','deal meadow','DEAL MEADOW','DEAL MEADOW / DEMO','USD · DEMO','DM','M','+','.','/','i','×','—','●','✳','ES'}
class Spanish(HTMLParser):
 def __init__(self):super().__init__(convert_charrefs=False);self.out=[];self.raw=False
 def handle_decl(self,decl):self.out.append(f'<!{decl}>')
 def handle_starttag(self,tag,attrs):
  raw=self.get_starttag_text()
  if tag=='html':raw=raw.replace('lang="en"','lang="es"')
  for name,value in attrs:
   if name in ('aria-label','placeholder') and value:
    if value in attributes:raw=raw.replace(f'{name}="{value}"',f'{name}="{attributes[value]}"')
    elif value!='ES: Leer en español':raise ValueError(f'Untranslated attribute: {value!r}')
  self.out.append(raw)
  if tag in ('script','style'):self.raw=True
 def handle_endtag(self,tag):
  self.out.append(f'</{tag}>')
  if tag in ('script','style'):self.raw=False
 def handle_data(self,data):
  if self.raw or not data.strip():self.out.append(data);return
  key=data.strip()
  if key in dictionary:replacement=dictionary[key]
  elif key in keep:replacement=key
  else:raise ValueError(f'Untranslated text: {key!r}')
  self.out.append(data.replace(key,replacement,1))
 def handle_entityref(self,name):self.out.append(f'&{name};')
 def handle_charref(self,name):self.out.append(f'&#{name};')
 def handle_comment(self,data):self.out.append(f'<!--{data}-->')
parser=Spanish();parser.feed((root/'workspace.html').read_text());result=''.join(parser.out)
source='<a class="language-switch" href="/workspace.es.html" lang="es" aria-label="ES: Leer en español">ES</a>'
target='<a class="language-switch" href="/workspace.html" lang="en" aria-label="EN: Read in English">EN</a>'
if result.count(source)!=1:raise SystemExit('Missing or unexpected language selector')
result=result.replace(source,target).replace('href="/"','href="/?lang=es"')
(root/'workspace.es.html').write_text(result);print('Generated Spanish workspace from checked English source.')
