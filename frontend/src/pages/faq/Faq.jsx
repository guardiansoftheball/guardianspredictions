import React, { useState, useMemo, useEffect } from 'react';
import { ChevronDown, Search, X } from "lucide-react";
import { useTranslation } from 'react-i18next';
import Navbar from '../../components/navbar/Navbar';
import Footer from '../../components/footer/Footer';
import { TopGlow } from '../../components/ui/BlueGlow';

const FAQ_DATA = [
  {
    questionKey: 'faq.q1',
    answerKey: 'faq.a1',
  },
  {
    questionKey: 'faq.q2',
    answerKey: 'faq.a2',
  },
  {
    questionKey: 'faq.q3',
    answerKey: 'faq.a3',
  },
  {
    questionKey: 'faq.q4',
    answerKey: 'faq.a4',
  },
];

function Faq() {
  const { t } = useTranslation();
  const [searchTerm, setSearchTerm] = useState('');
  const [openIndex, setOpenIndex] = useState(0);

  useEffect(() => {
    document.title = `${t('faq.heading')} | Guardians Predictions`;
  }, [t]);

  const filteredFaqs = useMemo(() => {
    const items = FAQ_DATA.map((faq) => ({
      question: t(faq.questionKey),
      answer: t(faq.answerKey),
    }));
    if (!searchTerm.trim()) return items;
    const lower = searchTerm.toLowerCase();
    return items.filter(
      (faq) =>
        faq.question.toLowerCase().includes(lower) ||
        faq.answer.toLowerCase().includes(lower)
    );
  }, [searchTerm, t]);

  const toggleFaq = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#050811]">
      <div className="relative">
        <TopGlow />
        <Navbar />

        <main className="relative z-10 mx-auto min-h-screen max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
          <header className="mb-8 border-b border-white/10 pb-8">
            <p className="mb-1 text-xs uppercase tracking-widest text-white/45">{t('faq.eyebrow')}</p>
            <h1 className="text-3xl font-bold text-white sm:text-4xl">{t('faq.heading')}</h1>
            <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-white/70">{t('faq.subtitle')}</p>
          </header>

          <div className="relative mb-6">
            <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/40" aria-hidden="true" />
            <input
              type="text"
              placeholder={t('faq.searchPlaceholder')}
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setOpenIndex(null);
              }}
              className="w-full rounded-xl border border-white/10 bg-white/[0.03] py-3 pl-11 pr-10 text-[15px] text-white placeholder-white/35 transition-colors focus:border-white/30 focus:outline-none"
            />
            {searchTerm && (
              <button
                onClick={() => {
                  setSearchTerm('');
                  setOpenIndex(null);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 transition-colors hover:text-white"
                aria-label={t('faq.clearSearch')}
              >
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="pb-16">
            {filteredFaqs.length === 0 ? (
              <p className="py-10 text-center text-[15px] text-white/50">{t('faq.noResults')}</p>
            ) : (
              filteredFaqs.map((faq, index) => {
                const open = openIndex === index;
                return (
                  <div key={faq.question} className="border-b border-white/10">
                    <button
                      onClick={() => toggleFaq(index)}
                      aria-expanded={open}
                      className="group flex w-full items-center justify-between gap-4 py-5 text-left"
                    >
                      <span className="text-lg font-semibold text-white">{faq.question}</span>
                      <ChevronDown
                        size={18}
                        aria-hidden="true"
                        className={`shrink-0 text-white/45 transition-transform duration-200 group-hover:text-white ${open ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {open && (
                      <p className="-mt-1 pb-6 text-[15px] leading-relaxed text-white/65">{faq.answer}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </main>
      </div>

      <Footer />
    </div>
  );
}

export default Faq;
