import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import Navbar from '../../components/navbar/Navbar';
import Footer from '../../components/footer/Footer';
import { TopGlow } from '../../components/ui/BlueGlow';
import { LEGAL_CONTENT, LEGAL_UPDATED } from './legalContent';

const formatDate = (iso, lang) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(lang === 'en' ? 'en-US' : 'es-AR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

const Paragraphs = ({ body }) =>
  body.map((block, i) =>
    Array.isArray(block) ? (
      <ul key={i} className="ml-5 list-disc space-y-1.5 marker:text-white/30">
        {block.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    ) : (
      <p key={i}>{block}</p>
    ),
  );

// Terms and Privacy pages. `doc` is "terms" or "privacy".
export default function LegalPage({ doc }) {
  const { i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage || i18n.language || 'es').startsWith('en') ? 'en' : 'es';
  const content = LEGAL_CONTENT[lang];
  const page = content[doc];

  useEffect(() => {
    document.title = `${page.title} | Guardians Predictions`;
    window.scrollTo(0, 0);
  }, [page.title]);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#050811]">
      <div className="relative">
        <TopGlow />
        <Navbar />
        <main className="relative z-10 mx-auto min-h-screen max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
          <header className="mb-10 border-b border-white/10 pb-8">
            <p className="mb-1 text-xs uppercase tracking-widest text-white/45">{page.eyebrow}</p>
            <h1 className="text-3xl font-bold text-white sm:text-4xl">{page.title}</h1>
            <p className="mt-3 text-sm text-white/45">
              {content.updatedLabel}: {formatDate(LEGAL_UPDATED, lang)}
            </p>
            <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-white/70">{page.intro}</p>
          </header>

          <div className="space-y-9 pb-16">
            {page.sections.map((section) => (
              <section key={section.title}>
                <h2 className="mb-3 text-lg font-semibold text-white">{section.title}</h2>
                <div className="space-y-3 text-[15px] leading-relaxed text-white/65">
                  <Paragraphs body={section.body} />
                </div>
              </section>
            ))}
          </div>
        </main>
      </div>
      <Footer />
    </div>
  );
}
