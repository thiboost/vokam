import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { translateFrenchToEnglish } from '../lib/i18nCatalog';

export type AppLanguage = 'fr' | 'en';

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  t: (fr: string, en: string) => string;
}

const STORAGE_KEY = 'vokam_lang';
const LEGACY_STORAGE_KEY = 'savoir_lang';

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'NOSCRIPT', 'SVG']);
const TRANSLATED_ATTRS = ['placeholder', 'title', 'aria-label'] as const;

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'fr',
  setLang: () => undefined,
  t: (fr) => fr,
});

function detectInitialLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (saved === 'en' || saved === 'fr') return saved;
  } catch {
    // ignore storage access issues
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('en') ? 'en' : 'fr';
  }
  return 'fr';
}

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  if (SKIP_TAGS.has(el.tagName.toUpperCase())) return true;
  if (el.getAttribute('contenteditable') === 'true') return true;
  if (el.closest('[data-no-translate]')) return true;
  return false;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(detectInitialLanguage);

  const origTextMap = useRef<WeakMap<Text, { source: string; translated: string }>>(new WeakMap());
  const origAttrMap = useRef<
    WeakMap<Element, Partial<Record<(typeof TRANSLATED_ATTRS)[number], { source: string; translated: string }>>>
  >(new WeakMap());

  const applyTranslationToElement = useCallback((el: Element, targetLang: AppLanguage) => {
    if (shouldSkipElement(el)) return;
    let stored = origAttrMap.current.get(el);
    for (const attr of TRANSLATED_ATTRS) {
      const current = el.getAttribute(attr);
      if (current === null) continue;
      if (targetLang === 'en') {
        const prev = stored?.[attr];
        const source = prev && prev.translated === current ? prev.source : current;
        const translated = translateFrenchToEnglish(source);
        if (translated !== source) {
          if (!stored) {
            stored = {};
            origAttrMap.current.set(el, stored);
          }
          stored[attr] = { source, translated };
          if (translated !== current) {
            el.setAttribute(attr, translated);
          }
        } else if (prev) {
          delete stored![attr];
        }
      } else if (stored?.[attr]) {
        const entry = stored[attr]!;
        if (current === entry.translated) {
          el.setAttribute(attr, entry.source);
        }
        delete stored[attr];
      }
    }
  }, []);

  const applyTranslationToTextNode = useCallback((node: Text, targetLang: AppLanguage) => {
    const parent = node.parentElement;
    if (shouldSkipElement(parent)) return;
    const current = node.nodeValue || '';
    if (!current.trim()) return;

    if (targetLang === 'en') {
      const prev = origTextMap.current.get(node);
      const source = prev && prev.translated === current ? prev.source : current;
      const translated = translateFrenchToEnglish(source);
      if (translated !== source) {
        origTextMap.current.set(node, { source, translated });
        if (translated !== current) {
          node.nodeValue = translated;
        }
      } else if (prev) {
        origTextMap.current.delete(node);
      }
    } else if (origTextMap.current.has(node)) {
      const entry = origTextMap.current.get(node)!;
      if (current === entry.translated) {
        node.nodeValue = entry.source;
      }
      origTextMap.current.delete(node);
    }
  }, []);

  const walkAndTranslate = useCallback(
    (root: Node, targetLang: AppLanguage) => {
      if (root.nodeType === Node.TEXT_NODE) {
        applyTranslationToTextNode(root as Text, targetLang);
        return;
      }
      if (root.nodeType !== Node.ELEMENT_NODE) return;
      const rootEl = root as Element;
      if (shouldSkipElement(rootEl)) return;

      applyTranslationToElement(rootEl, targetLang);

      const walker = document.createTreeWalker(
        rootEl,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
        {
          acceptNode: (n) => {
            if (n.nodeType === Node.ELEMENT_NODE) {
              return shouldSkipElement(n as Element)
                ? NodeFilter.FILTER_REJECT
                : NodeFilter.FILTER_ACCEPT;
            }
            return NodeFilter.FILTER_ACCEPT;
          },
        }
      );

      let curr: Node | null = walker.nextNode();
      while (curr) {
        if (curr.nodeType === Node.TEXT_NODE) {
          applyTranslationToTextNode(curr as Text, targetLang);
        } else if (curr.nodeType === Node.ELEMENT_NODE) {
          applyTranslationToElement(curr as Element, targetLang);
        }
        curr = walker.nextNode();
      }
    },
    [applyTranslationToElement, applyTranslationToTextNode]
  );

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage quota errors
    }

    walkAndTranslate(document.body, lang);

    if (lang !== 'en') return;

    let rafId = 0;
    const pendingRoots = new Set<Node>();
    const flush = () => {
      rafId = 0;
      pendingRoots.forEach((n) => walkAndTranslate(n, 'en'));
      pendingRoots.clear();
    };

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'childList') {
          m.addedNodes.forEach((node) => pendingRoots.add(node));
        } else if (m.type === 'characterData') {
          const textNode = m.target as Text;
          if (!shouldSkipElement(textNode.parentElement)) {
            const val = textNode.nodeValue || '';
            const prev = origTextMap.current.get(textNode);
            if (prev && prev.translated !== val) {
              origTextMap.current.delete(textNode);
            }
            pendingRoots.add(textNode);
          }
        }
      }
      if (pendingRoots.size > 0 && !rafId) {
        rafId = window.requestAnimationFrame(flush);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [lang, walkAndTranslate]);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
  }, []);

  const t = useCallback((fr: string, en: string) => (lang === 'en' ? en : fr), [lang]);

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
