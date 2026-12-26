import { auth, signIn } from '../auth';
import { redirect } from 'next/navigation';
import './login.css';

type Props = { searchParams: Promise<{ lang?: string }> };
export default async function Home({ searchParams }: Props) {
  const spanish = (await searchParams).lang === 'es';
  const destination = spanish ? '/workspace.es.html' : '/workspace.html';
  const session = await auth();
  if (session && typeof session.expires === 'string' && Number.isFinite(Date.parse(session.expires))) redirect(destination);
  const copy = spanish ? {
    tag: 'CRM · DEMO LOCAL', title: 'Cultiva relaciones. Impulsa oportunidades.',
    description: 'Un espacio de trabajo comercial para organizar contactos, dar seguimiento a oportunidades y avanzar con claridad.',
    welcome: 'Bienvenido a Deal Meadow', instruction: 'Ingresa con una cuenta de prueba para explorar el espacio local.',
    button: 'Ingresar', accounts: 'Usuarios de prueba: admin, seller, viewer u other.', password: 'Contraseña: demo-local',
    note: 'Este entorno es local y utiliza datos ficticios.',
    language: 'EN', languageLabel: 'EN: Read in English', languageHref: '/?lang=en',
  } : {
    tag: 'CRM · LOCAL DEMO', title: 'Grow relationships. Move opportunities forward.',
    description: 'A commercial workspace to organize contacts, follow opportunities and move forward with clarity.',
    welcome: 'Welcome to Deal Meadow', instruction: 'Sign in with a test account to explore the local workspace.',
    button: 'Sign in', accounts: 'Test users: admin, seller, viewer or other.', password: 'Password: demo-local',
    note: 'This is a local environment using fictional data.',
    language: 'ES', languageLabel: 'ES: Leer en español', languageHref: '/?lang=es',
  };
  return <main lang={spanish ? 'es' : 'en'} className="login-shell">
    <section className="login-intro">
      <div className="login-brand"><img src="/assets/deal-meadow-marca-propuesta.png" alt="" width="42" height="42"/><span>dealmeadow.<small>CUSTOMER RELATIONSHIP MANAGEMENT</small></span></div>
      <div className="login-story"><p className="login-tag">{copy.tag}</p><h1>{copy.title}</h1><p>{copy.description}</p></div>
      <div className="login-art" aria-hidden="true"><span></span><span></span><span></span><i>DM / CRM</i></div>
      <p className="login-foot">DEAL MEADOW · LOCAL WORKSPACE</p>
    </section>
    <section className="login-form-wrap">
      <a className="login-language" href={copy.languageHref} lang={spanish?'en':'es'} aria-label={copy.languageLabel}>{copy.language}</a>
      <div className="login-card"><p className="login-eyebrow">DEAL MEADOW / CRM</p><h2>{copy.welcome}</h2><p>{copy.instruction}</p>
        <form action={async()=>{'use server';await signIn('keycloak',{redirectTo:destination});}}><button>{copy.button}<span aria-hidden="true">→</span></button></form>
        <div className="login-demo"><strong>DEMO LOCAL</strong><p>{copy.accounts}<br/>{copy.password}</p></div>
        <p className="login-note">{copy.note}</p>
      </div>
    </section>
  </main>;
}
