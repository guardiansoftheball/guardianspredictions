import React from 'react';
import { useTranslation } from 'react-i18next';
import Navbar from '../../components/navbar/Navbar';
import Footer from '../../components/footer/Footer';
import { TopGlow } from '../../components/ui/BlueGlow';
import CommentModeration from '../../components/layouts/admin/CommentModeration';

// Comment moderation queue for admins and active moderators, laid out like
// the rest of the site (navbar + footer).
export default function CommentModerationPage() {
  const { t } = useTranslation();
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#050811]">
      <div className="relative">
        <TopGlow />
        <Navbar />
        <main className="relative z-10 mx-auto min-h-screen max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
          <header className="mb-8">
            <p className="mb-1 text-xs uppercase tracking-widest text-white/45">{t('moderation.eyebrow')}</p>
            <h1 className="text-3xl font-bold text-white sm:text-4xl">{t('moderation.title')}</h1>
            <p className="mt-2 max-w-2xl text-sm text-white/50">{t('moderation.subtitle')}</p>
          </header>
          <CommentModeration />
        </main>
      </div>
      <Footer />
    </div>
  );
}
