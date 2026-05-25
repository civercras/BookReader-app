import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Slider from '@react-native-community/slider';
import MultiSlider from '@ptomasroos/react-native-multi-slider';
import * as NavigationBar from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState, useRef } from 'react';
import { Modal, StyleSheet, Switch, Text, TouchableOpacity, View, FlatList, Alert, ActivityIndicator, BackHandler, Dimensions, Image, AppState, Animated, Linking, Pressable, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { pickAndSaveEpub, processEpubFromUri, ParsedChapter } from '../services/epub/unzipper';

interface SavedBook {
  id: string;
  name: string;
  uri: string;
  currentChapter: number;
  currentWord: number;
  displayChapter?: string;
}

const translations = {
  es: {
    library: "Biblioteca", empty: "Estantería vacía", add: "Añadir libro",
    noBooks: "Aún no tienes libros", getBooks: "Descargar libros gratis",
    unpacking: "Desempaquetando tomo...", unpackSub: "Los libros extensos pueden tardar unos segundos.",
    deleteTitle: "Borrar libro", deleteMsg: "¿Seguro que quieres eliminar este tomo de tu biblioteca?",
    cancel: "Cancelar", delete: "Borrar", loading: "Cargando...", toc: "Índice",
    frontMatter: "Información preliminar", capWord: "Capítulo", prelimWord: "Preliminar", capShort: "Cap.",
    words: "palabras", pages: "pág.", settings: "Ajustes", theme: "Tema",
    fontSize: "Tamaño Fuente", centerHighlight: "Resalte central",
    pauses: "Pausas punt.", smoothStart: "Inicio suave",
    accelCurve: "Aceleración", wordsToTarget: "Velocidad al llegar al tope",
    progSpd: "PPM", start: "Inicio", target: "Tope", language: "Idioma",
    skipTut: "Saltar tutorial",
    tomoCeroTitle: "Tomo Cero: Tutorial",
    tCeroText: "You are capable of reading three times faster than you think. Right now, you are reading this text at exactly five hundred words per minute. It feels fast, but your brain is already adapting to the rhythm. By focusing on the red letter, you eliminate all eye movement. This is pure biomechanical efficiency. In a few seconds, the speed will automatically increase to seven hundred and fifty words per minute. Just keep your eyes anchored in the center. Do not blink. Let the words come directly to your mind. You only need a little bit of focus to shatter your usual reading limits. I built this open-source app to help you achieve exactly this. It is completely free. It has no ads. Download the link in the comments and start reading your books at lightning speed.",
    tut1: "La barra superior indica tu progreso.\n¡Usa la bolita roja para deslizarte por el capítulo de forma manual!",
    tut2Title: "Gestos en la zona central:",
    tut2Tap: "Doble toque: Salta 10 palabras",
    tut2Hold: "Mantener: Pausa el texto",
    tut2Scrub: "Deslizar (Dial): Avanza/Retrocede",
    tut3: "Toca el Engranaje arriba a la derecha para abrir los Ajustes y configurar tu experiencia.",
    tut4: "Toca el fondo o desliza hacia abajo para cerrar los ajustes ↓",
    tut5Title: "VELOCIDAD PROGRESIVA",
    tut5Desc: "Arranca rápido desde tu 'Inicio' y frena suavemente al llegar a tu 'Tope'.",
    tutOk: "Entendido",
    epubOnly: "Solo archivos .epub",
    longPress: "Mantén para borrar",
    freeBooks: "Libros gratis →"
  },
  en: {
    library: "Library", empty: "Empty shelf", add: "Add book",
    noBooks: "You don't have any books yet", getBooks: "Get free books",
    unpacking: "Unpacking tome...", unpackSub: "Large books may take a few seconds.",
    deleteTitle: "Delete book", deleteMsg: "Are you sure you want to remove this tome from your library?",
    cancel: "Cancel", delete: "Delete", loading: "Loading...", toc: "Table of Contents",
    frontMatter: "Front Matter", capWord: "Chapter", prelimWord: "Preliminary", capShort: "Ch.",
    words: "words", pages: "pgs.", settings: "Settings", theme: "Theme",
    fontSize: "Font Size", centerHighlight: "Center Highlight",
    pauses: "Punct. Pauses", smoothStart: "Smooth Start",
    accelCurve: "Acceleration", wordsToTarget: "Speed to reach target",
    progSpd: "WPM", start: "Start", target: "Target", language: "Language",
    skipTut: "Skip tutorial",
    tomoCeroTitle: "Volume Zero: Tutorial",
    tCeroText: "You are capable of reading three times faster than you think. Right now, you are reading this text at exactly five hundred words per minute. It feels fast, but your brain is already adapting to the rhythm. By focusing on the red letter, you eliminate all eye movement. This is pure biomechanical efficiency. In a few seconds, the speed will automatically increase to seven hundred and fifty words per minute. Just keep your eyes anchored in the center. Do not blink. Let the words come directly to your mind. You only need a little bit of focus to shatter your usual reading limits. I built this open-source app to help you achieve exactly this. It is completely free. It has no ads. Download the link in the comments and start reading your books at lightning speed.",
    tut1: "The top bar shows your progress.\nUse the red dot to navigate the chapter manually!",
    tut2Title: "Center area gestures:",
    tut2Tap: "Double tap: Jump 10 words",
    tut2Hold: "Hold finger: Pause text",
    tut2Scrub: "Scrub (Dial): Fast-forward/Rewind",
    tut3: "Tap the Gear icon on the top right to open Settings and configure your experience.",
    tut4: "Tap the background or swipe down to close settings ↓",
    tut5Title: "PROGRESSIVE SPEED",
    tut5Desc: "Accelerates quickly from 'Start' and eases gently into your 'Target'.",
    tutOk: "Got it",
    epubOnly: ".epub files only",
    longPress: "Hold to delete",
    freeBooks: "Free books →"
  }
};
const AnimatedWPM = ({ start, target, label }: { start: number, target: number, label: string }) => {
  const numStart = Number(start) || 150;
  const numTarget = Number(target) || 300;
  const [current, setCurrent] = useState(numStart);
  
  useEffect(() => {
    let step = 0;
    const totalSteps = 25;
    let isPausedAtTop = false;
    
    const interval = setInterval(() => {
      if (isPausedAtTop) {
        step = 0;
        setCurrent(numStart);
        isPausedAtTop = false;
        return;
      }
      step++;
      const progress = step / totalSteps;
      const curve = 1 - Math.pow(1 - progress, 3);
      const val = Math.round(numStart + (curve * (numTarget - numStart)));
      if (step >= totalSteps) {
        setCurrent(numTarget);
        isPausedAtTop = true;
      } else {
        setCurrent(val);
      }
    }, 100);
    return () => clearInterval(interval);
  }, [numStart, numTarget]);

  return (
    <View style={styles.animatedWpmBox}>
      <Ionicons name="trending-up" size={20} color="#E53935" style={{ marginRight: 8 }} />
      <Text style={styles.animatedWpmNumber}>{current} <Text style={styles.animatedWpmLabel}>{label}</Text></Text>
    </View>
  );
};

// FIX: converts accelLevel (1–10) to word-ramp count.
// Higher level = fewer words needed = faster acceleration.
const accelLevelToRamp = (level: number): number => Math.round(2000 / Math.max(1, level));

export default function App() {
  const [library, setLibrary] = useState<SavedBook[]>([]);
  const [currentBookId, setCurrentBookId] = useState<string | null>(null);

  const [chapters, setChapters] = useState<ParsedChapter[]>([]);
  const [currentChapterIndex, setCurrentChapterIndex] = useState(0);
  
  const [isChaptersVisible, setIsChaptersVisible] = useState(false);
  const [isSettingsVisible, setIsSettingsVisible] = useState(false);
  const [showContext, setShowContext] = useState(false);
  const [infoExpanded, setInfoExpanded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const [words, setWords] = useState<string[]>([]);
  const [currentWordIndex, setCurrentWordIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  
  const [isHolding, setIsHolding] = useState(false);
  const lastTapRef = useRef(0);
  const scrubXRef = useRef(0);
  const holdTimerRef = useRef<NodeJS.Timeout | null>(null);
  
  const [resumeCountdown, setResumeCountdown] = useState(0);
  
  const [isSettingsLoaded, setIsSettingsLoaded] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [lang, setLang] = useState<'es' | 'en'>('es');
  const [wpm, setWpm] = useState(350);
  const [progressiveSpeed, setProgressiveSpeed] = useState(false);
  const [targetWpm, setTargetWpm] = useState(500);
  const [progressiveWordCount, setProgressiveWordCount] = useState(0);
  // FIX: replaced progressiveRamp (100–5000) with accelLevel (1–10).
  // accelLevel 10 = fastest (ramp ≈ 200 words), 1 = slowest (ramp ≈ 2000 words).
  const [accelLevel, setAccelLevel] = useState(5);

  const [slowStart, setSlowStart] = useState(false);
  const [punctuationPauses, setPunctuationPauses] = useState(true);
  const [showHighlight, setShowHighlight] = useState(true);
  // FIX: reduced max font size from 52 to 44 to prevent long words overflowing
  const [fontSize, setFontSize] = useState(44);
  const [theme, setTheme] = useState<'light' | 'sepia' | 'dark'>('light');

  const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
  const t = translations[lang];

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // ANIM 2: context panel slides up from bottom
  const contextSlideAnim = useRef(new Animated.Value(1)).current; // 1 = fully off-screen (below)
  const contextFadeAnim  = useRef(new Animated.Value(0)).current;

  // ANIM 3: play/pause button spring scale
  const playBtnScale = useRef(new Animated.Value(1)).current;

  // ANIM 4: chapter fade-in on load
  const chapterFadeAnim = useRef(new Animated.Value(1)).current;

  // Context mode scroll-to-current-word
  const contextScrollRef = useRef<ScrollView>(null);
  const [contextWordY, setContextWordY] = useState(0);

  // ANIM 2: drive context panel in/out when showContext changes
  useEffect(() => {
    if (showContext) {
      contextSlideAnim.setValue(1);
      contextFadeAnim.setValue(0);
      Animated.parallel([
        Animated.timing(contextSlideAnim, { toValue: 0, duration: 280, useNativeDriver: true }),
        Animated.timing(contextFadeAnim,  { toValue: 1, duration: 220, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(contextSlideAnim, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.timing(contextFadeAnim,  { toValue: 0, duration: 180, useNativeDriver: true }),
      ]).start();
    }
  }, [showContext]);

  // Auto-scroll context view to current word whenever it opens or the word changes
  useEffect(() => {
    if (!showContext) return;
    const timer = setTimeout(() => {
      contextScrollRef.current?.scrollTo({ y: Math.max(0, contextWordY - 130), animated: false });
    }, 60); // small delay so layout has settled
    return () => clearTimeout(timer);
  }, [showContext, contextWordY]);

  const stateRef = useRef({ library, currentBookId, currentChapterIndex, currentWordIndex, chapters });
  useEffect(() => { stateRef.current = { library, currentBookId, currentChapterIndex, currentWordIndex, chapters }; });

  useEffect(() => { NavigationBar.setVisibilityAsync("hidden"); }, []);

  useEffect(() => {
    const loadInitialData = async () => {
      try {
        const savedSettings = await AsyncStorage.getItem('@qr_settings');
        if (savedSettings) {
          const parsed = JSON.parse(savedSettings);
          if (parsed.lang) setLang(parsed.lang);
          setWpm(Number(parsed.wpm) || 350);
          setProgressiveSpeed(!!parsed.progressiveSpeed);
          setTargetWpm(Number(parsed.targetWpm) || 500);
          // FIX: load accelLevel; fall back to 5 if old progressiveRamp format
          setAccelLevel(Number(parsed.accelLevel) || 5);
          setSlowStart(!!parsed.slowStart);
          setPunctuationPauses(parsed.punctuationPauses !== false);
          setShowHighlight(parsed.showHighlight !== false);
          setFontSize(Number(parsed.fontSize) || 44);
          setTheme(parsed.theme || 'light');
        }

        const savedTut = await AsyncStorage.getItem('@qr_tut');
        let currentTut = savedTut ? parseInt(savedTut) : 0;
        setTutorialStep(currentTut);

        const savedLibrary = await AsyncStorage.getItem('@qr_library');
        let parsedLib = savedLibrary ? JSON.parse(savedLibrary) : [];
        
        if (parsedLib.length === 0 && currentTut === 0) {
          const mockBook = {
            id: "tomo_cero_id", name: translations[parsedLib.lang || 'es'].tomoCeroTitle,
            uri: 'tutorial://tomo_cero', currentChapter: 0, currentWord: 0, displayChapter: 'Tutorial'
          };
          parsedLib = [mockBook];
          await AsyncStorage.setItem('@qr_library', JSON.stringify(parsedLib));
        }
        setLibrary(parsedLib);
      } catch (e) { console.error(e) }
      setIsSettingsLoaded(true);
    };
    loadInitialData();
  }, []);

  useEffect(() => {
    if (isSettingsLoaded) {
      // FIX: save accelLevel instead of progressiveRamp
      AsyncStorage.setItem('@qr_settings', JSON.stringify({
        lang, wpm, progressiveSpeed, targetWpm, accelLevel,
        slowStart, punctuationPauses, showHighlight, fontSize, theme
      }));
    }
  }, [lang, wpm, progressiveSpeed, targetWpm, accelLevel, slowStart, punctuationPauses, showHighlight, fontSize, theme, isSettingsLoaded]);

  // FIX: reset word counter when accelLevel changes too
  useEffect(() => { setProgressiveWordCount(0); }, [wpm, targetWpm, progressiveSpeed, accelLevel]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextAppState => {
      if (nextAppState.match(/inactive|background/) && stateRef.current.currentBookId) {
        const { library: refLib, currentBookId: refId, currentChapterIndex: refChIdx, currentWordIndex: refWIdx, chapters: refChaps } = stateRef.current;
        const displayLabel = refChaps[refChIdx]?.label || 'Inicio';
        const updatedLibrary = refLib.map(b => b.id === refId ? { ...b, currentChapter: refChIdx, currentWord: refWIdx, displayChapter: displayLabel } : b);
        setLibrary(updatedLibrary);
        AsyncStorage.setItem('@qr_library', JSON.stringify(updatedLibrary));
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (isSettingsLoaded && library.length === 0 && !isPlaying) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.15, duration: 800, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true })
        ])
      ).start();
      Animated.timing(fadeAnim, { toValue: 0.8, duration: 1500, useNativeDriver: true }).start();
    } else {
      pulseAnim.setValue(1);
      fadeAnim.setValue(0);
    }
  }, [library.length, isSettingsLoaded, isPlaying]);

  useEffect(() => {
    if (tutorialStep === 4 && !isSettingsVisible) {
      setTutorialStep(5);
    }
  }, [isSettingsVisible, tutorialStep]);

  const completeTutorial = () => {
    setTutorialStep(99);
    AsyncStorage.setItem('@qr_tut', '99');
    setIsSettingsVisible(false);
    setShowContext(false);
  };

  const getThemeColors = () => {
    switch(theme) {
      case 'light': return { bg: '#F5F5F7', text: '#121212', uiText: '#4A4A4A', surface: '#FFFFFF', border: '#D1D1D6', shelf: '#C8C8CE', shelfFace: '#A8A8B0', flatShadow: 'rgba(0,0,0,0.18)', tome: '#2C2C2E', tomeText: '#EBEBEB' };
      case 'sepia': return { bg: '#F4ECD8', text: '#5B4636', uiText: '#7A6451', surface: '#FDF6E3', border: '#E8DEC5', shelf: '#C8B090', shelfFace: '#A89070', flatShadow: 'rgba(60,30,0,0.18)', tome: '#4A3626', tomeText: '#FDF6E3' };
      case 'dark': default: return { bg: '#121212', text: '#FFFFFF', uiText: '#8E8E93', surface: '#1E1E1E', border: '#333333', shelf: '#2C2C2E', shelfFace: '#1A1A1C', flatShadow: 'rgba(0,0,0,0.55)', tome: '#1A1A1C', tomeText: '#8E8E93' };
    }
  };
  const colors = getThemeColors();

  // Deterministic cover color from book id — same book always gets same palette.
  // Two sets: one for light/sepia themes (dark, rich tones), one for dark theme (deeper).
  const COVER_PALETTES = theme === 'dark'
    ? [
        { bg: '#1C3354', text: '#AECBE8' }, // navy
        { bg: '#2E4A2E', text: '#A8CCA8' }, // forest
        { bg: '#3B2020', text: '#D4A0A0' }, // burgundy
        { bg: '#2C2240', text: '#BBA8D9' }, // plum
        { bg: '#1A3535', text: '#8FCACA' }, // teal
        { bg: '#3A2A10', text: '#D4B483' }, // amber
        { bg: '#1E1E3A', text: '#9B9BCC' }, // indigo
        { bg: '#2A1A2A', text: '#C49BC4' }, // violet
      ]
    : [
        { bg: '#1C3354', text: '#AECBE8' },
        { bg: '#2E4A2E', text: '#C8E6C8' },
        { bg: '#5C1A1A', text: '#F0BABA' },
        { bg: '#2C2240', text: '#D0C0F0' },
        { bg: '#1A3535', text: '#A0D4D4' },
        { bg: '#4A3000', text: '#F0D090' },
        { bg: '#1E1E5A', text: '#A0A0E0' },
        { bg: '#3A1A3A', text: '#D4A0D4' },
      ];

  const getBookCoverColors = (bookId: string) => {
    // Simple hash of the id string → stable index into palette
    const hash = bookId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    return COVER_PALETTES[hash % COVER_PALETTES.length];
  };
  const getTranslatedLabel = (label: string) => label.replace('Capítulo', t.capWord).replace('Preliminar', t.prelimWord);

  // Abbreviates chapter label so it always fits on the ribbon without wrapping.
  // "Capítulo 12" → "12", "Chapter 3" → "3", "Preliminar" → "PRE", anything else → first 6 chars
  const getRibbonLabel = (displayChapter: string | undefined, chapterIndex: number): string => {
    const raw = displayChapter || `${t.capShort} ${chapterIndex}`;
    const translated = getTranslatedLabel(raw);
    // If it contains a chapter word + number, show only the number
    const numMatch = translated.match(/\d+/);
    if (numMatch && (translated.toLowerCase().includes(t.capWord.toLowerCase()) || translated.toLowerCase().includes(t.capShort.toLowerCase()))) {
      return numMatch[0];
    }
    // Preliminary / front matter type
    if (translated.toLowerCase().includes(t.prelimWord.toLowerCase()) || translated.toLowerCase().includes('front') || translated.toLowerCase().includes('prelim')) {
      return lang === 'es' ? 'PRE' : 'PRE';
    }
    // Tutorial
    if (translated.toLowerCase().includes('tutorial') || translated.toLowerCase().includes('inicio') || translated.toLowerCase().includes('start')) {
      return lang === 'es' ? 'INI' : 'INI';
    }
    // Fallback: first 5 chars uppercased
    return translated.slice(0, 5).toUpperCase();
  };

  const importNewBook = async () => {
    const bookData = await pickAndSaveEpub();
    if (!bookData) return;
    setIsLoading(true);
    setTimeout(async () => {
      const newBook: SavedBook = { id: Date.now().toString(), name: bookData.name, uri: bookData.uri, currentChapter: 0, currentWord: 0, displayChapter: 'Inicio' };
      const updatedLibrary = [newBook, ...library];
      setLibrary(updatedLibrary);
      await AsyncStorage.setItem('@qr_library', JSON.stringify(updatedLibrary));
      await openBookDirectly(newBook);
    }, 100);
  };

  const openBook = (book: SavedBook) => { setIsLoading(true); setTimeout(() => openBookDirectly(book), 100); };

  const openBookDirectly = async (book: SavedBook) => {
    setCurrentBookId(book.id);
    if (book.uri === 'tutorial://tomo_cero') {
      const text = t.tCeroText;
      const mockChapters = [{ text, wordCount: text.split(/\s+/).length, isMain: true, label: 'Tutorial' }];
      setChapters(mockChapters);
      setCurrentChapterIndex(0);
      const chapterWords = text.split(/\s+/);
      setWords(chapterWords);
      setCurrentWordIndex(Math.min(book.currentWord, chapterWords.length - 1));
      setIsPlaying(true); setIsPaused(true); setShowContext(false); setResumeCountdown(0); setProgressiveWordCount(0);
      setIsLoading(false);
      setTutorialStep(1);
      AsyncStorage.setItem('@qr_tut', '1');
      return;
    }

    const extractedChapters = await processEpubFromUri(book.uri);
    if (extractedChapters && extractedChapters.length > 0) {
      setChapters(extractedChapters);
      const targetChapter = book.currentChapter < extractedChapters.length ? book.currentChapter : 0;
      setCurrentChapterIndex(targetChapter);
      const chapterWords = extractedChapters[targetChapter].text.split(/\s+/);
      setWords(chapterWords);
      setCurrentWordIndex(Math.min(book.currentWord, chapterWords.length - 1));
      setIsPlaying(true); setIsPaused(true); setShowContext(false); setResumeCountdown(0); setProgressiveWordCount(0);
    }
    setIsLoading(false);
  };

  const deleteBook = (id: string) => {
    Alert.alert(t.deleteTitle, t.deleteMsg, [{ text: t.cancel, style: "cancel" }, { text: t.delete, style: "destructive", onPress: async () => {
      const updatedLibrary = library.filter(b => b.id !== id);
      setLibrary(updatedLibrary);
      await AsyncStorage.setItem('@qr_library', JSON.stringify(updatedLibrary));
    }}]);
  };

  const saveProgress = async () => {
    if (!currentBookId) return;
    const displayLabel = chapters[currentChapterIndex]?.label || 'Inicio';
    const updatedLibrary = library.map(b => b.id === currentBookId ? { ...b, currentChapter: currentChapterIndex, currentWord: currentWordIndex, displayChapter: displayLabel } : b);
    setLibrary(updatedLibrary);
    await AsyncStorage.setItem('@qr_library', JSON.stringify(updatedLibrary));
  };

  // ANIM 3: spring helper for play/pause button
  const triggerPlaySpring = () => {
    playBtnScale.setValue(0.88);
    Animated.spring(playBtnScale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 30,
      bounciness: 10,
    }).start();
  };

  const handleStop = async () => { 
    await saveProgress(); 
    if (currentBookId === 'tomo_cero_id' && tutorialStep < 99) {
      completeTutorial();
    }
    setIsPlaying(false); setIsPaused(false); setIsHolding(false); setResumeCountdown(0); setCurrentBookId(null); 
  };
  const handleStopRef = useRef(handleStop);
  useEffect(() => { handleStopRef.current = handleStop; });

  useEffect(() => {
    const backAction = () => {
      if (isSettingsVisible || isChaptersVisible) return false;
      if (isPlaying) { handleStopRef.current(); return true; }
      return false;
    };
    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [isPlaying, isSettingsVisible, isChaptersVisible]);

  const loadChapter = (chapterList: ParsedChapter[], index: number) => {
    if (!chapterList || !chapterList[index]) return;
    // ANIM 4: fade out → swap words → fade in
    Animated.timing(chapterFadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }).start(() => {
      setCurrentChapterIndex(index);
      setWords(chapterList[index].text.split(/\s+/));
      setCurrentWordIndex(0);
      setProgressiveWordCount(0);
      setIsChaptersVisible(false);
      setIsPaused(true);
      Animated.timing(chapterFadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    });
  };

  // FIX: use accelLevelToRamp(accelLevel) instead of progressiveRamp
  const getCurrentDynamicWpm = () => {
    const numWpm = Number(wpm);
    const numTarget = Number(targetWpm);
    const ramp = accelLevelToRamp(accelLevel);

    if (!progressiveSpeed || numTarget <= numWpm) return numWpm;
    
    const progress = Math.min(progressiveWordCount / Math.max(1, ramp), 1);
    const curve = 1 - Math.pow(1 - progress, 3);
    
    return numWpm + (curve * (numTarget - numWpm));
  };

  useEffect(() => {
    const isTutorialActive = tutorialStep > 0 && tutorialStep < 99 && currentBookId === 'tomo_cero_id';
    if (!isPlaying || isPaused || isHolding || words.length === 0 || (isTutorialActive && tutorialStep > 2)) return;
    
    let currentSpeed = getCurrentDynamicWpm();
    let delay = (60 / currentSpeed) * 1000;
    const currentWord = words[currentWordIndex] || '';
    
    if (punctuationPauses && /[.,;:!?…\-—]/.test(currentWord)) {
      if (/[.!?…—]/.test(currentWord) || currentWord.includes('...')) delay *= 2.5; else delay *= 2.0;
    }
    if (slowStart && currentWordIndex < 4) delay *= (4 - currentWordIndex);
    if (resumeCountdown > 0) delay *= (resumeCountdown + 1);
    
    const cleanWord = currentWord.replace(/[.,;:!?…\-—'"]/g, '');
    if (cleanWord.length > 7) {
      const extraChars = cleanWord.length - 7;
      delay *= (1 + (extraChars * 0.15));
    }
    
    const timer = setTimeout(() => {
      if (resumeCountdown > 0) setResumeCountdown(prev => prev - 1);
      
      if (currentWordIndex >= words.length - 1) {
        if (currentChapterIndex < chapters.length - 1) {
           loadChapter(chapters, currentChapterIndex + 1); 
        } else {
           setIsPaused(true); 
        }
      } else {
        setCurrentWordIndex(prev => prev + 1);
        const ramp = accelLevelToRamp(accelLevel);
        if (progressiveSpeed && progressiveWordCount < ramp) {
           setProgressiveWordCount(prev => prev + 1);
        }
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [isPlaying, isPaused, isHolding, currentWordIndex, words, wpm, progressiveSpeed, targetWpm, accelLevel, currentChapterIndex, chapters, punctuationPauses, slowStart, resumeCountdown, progressiveWordCount, tutorialStep, currentBookId]);

  const handleTouchStart = (e: any) => {
    const isTutorialActive = tutorialStep > 0 && tutorialStep < 99 && currentBookId === 'tomo_cero_id';
    if (showContext || isTutorialActive) return;
    
    const now = Date.now();
    const pageX = e.nativeEvent.pageX;
    
    if (now - lastTapRef.current < 300) {
      const isLeft = pageX < screenWidth / 2;
      setCurrentWordIndex(prev => Math.max(0, Math.min(words.length - 1, prev + (isLeft ? -10 : 10))));
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(()=>{});
      lastTapRef.current = 0; 
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    } else {
      lastTapRef.current = now;
      scrubXRef.current = pageX;
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      holdTimerRef.current = setTimeout(() => {
        setIsHolding(true);
        setIsPaused(true); 
      }, 150); 
    }
  };

  const handleTouchMove = (e: any) => {
    const isTutorialActive = tutorialStep > 0 && tutorialStep < 99 && currentBookId === 'tomo_cero_id';
    if (!isHolding || showContext || isTutorialActive) return;
    
    const currentX = e.nativeEvent.pageX;
    const diff = currentX - scrubXRef.current;
    
    if (Math.abs(diff) > 25) { 
      setCurrentWordIndex(prev => {
        const next = Math.max(0, Math.min(words.length - 1, prev + (diff > 0 ? 1 : -1)));
        if (next !== prev) Haptics.selectionAsync().catch(()=>{});
        return next;
      });
      scrubXRef.current = currentX;
    }
  };

  const handleTouchEnd = () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    if (isHolding) {
      setIsHolding(false);
      setResumeCountdown(3); 
    }
  };

  const renderWordWithORP = (word: string, customColor?: string) => {
    if (!word) return null;
    const pivot = Math.max(0, Math.floor((word.length - 1) / 2));
    return (
      <View style={styles.wordRow}>
        <Text style={[styles.leftText, { color: customColor || colors.text, fontSize }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{word.slice(0, pivot)}</Text>
        <Text style={[styles.centerText, { color: showHighlight && !isHolding ? '#E53935' : (customColor || colors.text), fontSize }]} adjustsFontSizeToFit minimumFontScale={0.5}>{word[pivot]}</Text>
        <Text style={[styles.rightText, { color: customColor || colors.text, fontSize }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{word.slice(pivot + 1)}</Text>
      </View>
    );
  };

  const renderTutorialOverlay = () => {
    const isTutorialActive = tutorialStep > 0 && tutorialStep < 99 && currentBookId === 'tomo_cero_id';
    if (!isTutorialActive) return null;

    let spot: { x: number, y: number, w: number, h: number, r: number } | null = null;
    let text = '';
    let textPos = {};
    let showOkButton = false;
    let invisibleAction: (() => void) | null = null;

    if (tutorialStep === 1) {
      spot = { x: 20, y: 85, w: screenWidth - 40, h: 30, r: 15 };
      text = t.tut1; textPos = { top: 130, left: 20, right: 20 };
      showOkButton = true;
    } else if (tutorialStep === 2) {
      textPos = { top: '35%', left: 20, right: 20 };
      showOkButton = true;
    } else if (tutorialStep === 3) {
      spot = { x: screenWidth - 70, y: 25, w: 60, h: 60, r: 30 };
      text = t.tut3; textPos = { top: 110, right: 20, left: 60 };
      invisibleAction = () => { 
        setIsPaused(true); 
        setIsSettingsVisible(true); 
        setTimeout(() => setTutorialStep(4), 400); 
      };
    } else if (tutorialStep === 5) {
      spot = { x: 10, y: screenHeight - 190, w: screenWidth - 20, h: 60, r: 10 };
      textPos = { top: 120, left: 20, right: 20 };
      showOkButton = true;
    }

    if (tutorialStep === 4) return null; 

    return (
      <View style={[StyleSheet.absoluteFill, { zIndex: 1000, elevation: 1000 }]} pointerEvents="auto">
        {spot ? (
          <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
            <View style={{
              position: 'absolute', left: spot.x - 3000, top: spot.y - 3000, width: spot.w + 6000, height: spot.h + 6000,
              borderWidth: 3000, borderColor: 'rgba(0,0,0,0.85)', borderRadius: 3000 + spot.r
            }} />
          </View>
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.85)' }]} pointerEvents="none" />
        )}
        
        <TouchableOpacity 
          style={{ position: 'absolute', top: 50, left: 20, zIndex: 2000, backgroundColor: 'rgba(0,0,0,0.85)', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }} 
          onPress={completeTutorial}
        >
          <Text style={{ color: '#FFF', fontWeight: 'bold', fontSize: 13 }}>{t.skipTut}</Text>
        </TouchableOpacity>

        <View style={[styles.tooltipBox, textPos]} pointerEvents="box-none">
           {tutorialStep === 2 ? (
             <View style={{ alignItems: 'center' }}>
               <Text style={[styles.tooltipText, { textAlign: 'center', marginBottom: 15, fontWeight: 'bold' }]}>{t.tut2Title}</Text>
               <View style={styles.gestureRow}>
                 <Ionicons name="play-forward" size={24} color="#E53935" style={styles.gestureIcon} />
                 <Text style={styles.gestureText}>{t.tut2Tap}</Text>
               </View>
               <View style={styles.gestureRow}>
                 <Ionicons name="finger-print" size={24} color="#E53935" style={styles.gestureIcon} />
                 <Text style={styles.gestureText}>{t.tut2Hold}</Text>
               </View>
               <View style={[styles.gestureRow, { marginBottom: 0 }]}>
                 <Ionicons name="swap-horizontal" size={24} color="#E53935" style={styles.gestureIcon} />
                 <Text style={styles.gestureText}>{t.tut2Scrub}</Text>
               </View>
             </View>
           ) : tutorialStep === 5 ? (
             <View style={{ alignItems: 'center' }}>
               <Text style={[styles.tooltipText, { textAlign: 'center', fontWeight: 'bold', marginBottom: 5 }]}>{t.tut5Title}</Text>
               <Text style={[styles.tooltipText, { textAlign: 'center', marginBottom: 10 }]}>{t.tut5Desc}</Text>
               {/* FIX: pass language-aware label */}
               <AnimatedWPM start={Number(wpm)} target={Number(targetWpm)} label={t.progSpd} />
             </View>
           ) : (
             <Text style={styles.tooltipText}>{text}</Text>
           )}

           {showOkButton && (
             <TouchableOpacity style={[styles.tooltipBtn, (tutorialStep === 2 || tutorialStep === 5) ? { alignSelf: 'center', marginTop: 20 } : {}]} onPress={() => {
               if (tutorialStep === 1) setTutorialStep(2);
               else if (tutorialStep === 2) setTutorialStep(3);
               else if (tutorialStep === 5) completeTutorial();
             }}>
               <Text style={styles.tooltipBtnText}>{t.tutOk}</Text>
             </TouchableOpacity>
           )}
        </View>

        {invisibleAction && spot && (
           <TouchableOpacity style={{ position: 'absolute', left: spot.x, top: spot.y, width: spot.w, height: spot.h }} onPress={invisibleAction} />
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]} edges={['top', 'left', 'right']}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} hidden={isPlaying} />
      {isLoading && (
        <View style={styles.loadingOverlay}>
          <View style={[styles.loadingBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <ActivityIndicator size="large" color="#E53935" />
            <Text style={[styles.loadingText, { color: colors.text }]}>{t.unpacking}</Text>
            <Text style={[styles.loadingSubtext, { color: colors.uiText }]}>{t.unpackSub}</Text>
          </View>
        </View>
      )}

      {renderTutorialOverlay()}

      {isPlaying ? (
        <>
          {/* ─── READER HEADER ─── */}
          {/* FIX: replaced absolute-positioned buttons with a flex row to eliminate hitbox overlap */}
          <View style={styles.headerReader}>
            <View style={styles.headerRow}>
              <TouchableOpacity
                style={styles.headerBtn}
                onPress={() => { setIsPaused(true); setIsChaptersVisible(true); }}
              >
                <Ionicons name="list-sharp" size={26} color={colors.uiText} />
              </TouchableOpacity>

              <Text style={[styles.chapterHeader, { color: colors.uiText }]} numberOfLines={1}>
                {chapters[currentChapterIndex] ? getTranslatedLabel(chapters[currentChapterIndex].label) : t.loading}
              </Text>

              <TouchableOpacity
                style={styles.headerBtn}
                onPress={() => { setIsPaused(true); setIsSettingsVisible(true); }}
              >
                <Ionicons name="settings-sharp" size={24} color={colors.uiText} />
              </TouchableOpacity>
            </View>

            <View style={styles.topProgressContainer}>
              <Slider
                style={styles.topSlider}
                minimumValue={0}
                maximumValue={words.length > 0 ? words.length - 1 : 1}
                value={currentWordIndex}
                onSlidingStart={() => setIsPaused(true)}
                onValueChange={val => setCurrentWordIndex(Math.floor(val))}
                minimumTrackTintColor="#E53935"
                maximumTrackTintColor={colors.border}
                thumbTintColor="#E53935"
              />
              <Text style={[styles.progressText, { color: colors.uiText }]}>
                {Math.floor((currentWordIndex / (words.length || 1)) * 100)}%
              </Text>
            </View>
          </View>

          <View style={styles.readerContainer}>
            <View 
              style={[StyleSheet.absoluteFill, { zIndex: 10 }]} 
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onTouchCancel={handleTouchEnd}
            />
            
            {/* ANIM 4: word area fades when chapter changes */}
            <Animated.View style={[styles.wordContainer, { opacity: chapterFadeAnim }]} pointerEvents="none">
              <View style={{ width: '100%', alignItems: 'center', justifyContent: 'center' }}>
                {renderWordWithORP(words[currentWordIndex])}
              </View>

              {isHolding && currentWordIndex > 0 && (
                <Text style={[styles.adjacentText, { right: '65%', color: colors.text, fontSize: fontSize * 0.55, opacity: 0.15 }]} numberOfLines={1}>
                  {words[currentWordIndex - 1]}
                </Text>
              )}
              {isHolding && currentWordIndex < words.length - 1 && (
                <Text style={[styles.adjacentText, { left: '65%', color: colors.text, fontSize: fontSize * 0.55, opacity: 0.15 }]} numberOfLines={1}>
                  {words[currentWordIndex + 1]}
                </Text>
              )}
            </Animated.View>

            {/* ANIM 2: context panel slides up from bottom + fades in.
                Always rendered so the exit animation plays; hidden via pointerEvents when closed. */}
            <Animated.View
              pointerEvents={showContext ? 'auto' : 'none'}
              style={[
                StyleSheet.absoluteFill,
                {
                  zIndex: 95,
                  opacity: contextFadeAnim,
                  transform: [{
                    translateY: contextSlideAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, 600],
                    }),
                  }],
                },
              ]}
            >
              {/* Dim backdrop */}
              <TouchableOpacity
                style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }]}
                activeOpacity={1}
                onPress={() => setShowContext(false)}
              />
              {/* Context panel */}
              <View style={[styles.contextPanel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={[styles.contextHeader, { borderBottomColor: colors.border }]}>
                  <Text style={[styles.contextHeaderTitle, { color: colors.uiText }]} numberOfLines={1}>
                    {chapters[currentChapterIndex] ? getTranslatedLabel(chapters[currentChapterIndex].label) : ''}
                  </Text>
                  <Text style={[styles.contextHeaderPos, { color: colors.uiText }]}>
                    {currentWordIndex + 1} / {words.length}
                  </Text>
                  <TouchableOpacity onPress={() => setShowContext(false)} style={styles.contextCloseBtn}>
                    <Ionicons name="close" size={20} color={colors.uiText} />
                  </TouchableOpacity>
                </View>
                <ScrollView
                  ref={contextScrollRef}
                  contentContainerStyle={styles.contextScrollContent}
                  showsVerticalScrollIndicator={true}
                >
                  {(() => {
                    const startIdx = Math.max(0, currentWordIndex - 750);
                    const endIdx   = Math.min(words.length - 1, currentWordIndex + 750);
                    const slice    = words.slice(startIdx, endIdx + 1);
                    return (
                      <View style={styles.contextWordWrap}>
                        {slice.map((w, i) => {
                          const actualIndex = startIdx + i;
                          const isCurrent   = actualIndex === currentWordIndex;
                          return (
                            <Text
                              key={actualIndex}
                              onLayout={isCurrent ? (e) => setContextWordY(e.nativeEvent.layout.y) : undefined}
                              onPress={() => { setCurrentWordIndex(actualIndex); setResumeCountdown(0); setShowContext(false); }}
                              style={[
                                styles.contextWord,
                                {
                                  color: isCurrent ? '#E53935' : colors.text,
                                  fontWeight: isCurrent ? 'bold' : 'normal',
                                  backgroundColor: isCurrent ? 'rgba(229,57,53,0.08)' : 'transparent',
                                }
                              ]}
                            >
                              {w}{' '}
                            </Text>
                          );
                        })}
                      </View>
                    );
                  })()}
                </ScrollView>
              </View>
            </Animated.View>

            <View style={[styles.readerControls, { zIndex: 20 }]} pointerEvents="box-none">
              <View style={styles.wpmContainer}>
                 <View style={styles.wpmHeader}>
                   <Text style={[styles.sliderNumber, { color: colors.uiText }]}>{isPlaying && progressiveSpeed ? `${Math.round(getCurrentDynamicWpm())}` : `${wpm}`}</Text>
                   <View style={styles.progressiveToggle}>
                     <Text style={{ fontSize: 11, color: colors.uiText, marginRight: 2, fontWeight: 'bold' }}>{t.progSpd}</Text>
                     <Ionicons name="trending-up" size={16} color={colors.uiText} style={{ marginRight: 6 }} />
                     <Switch value={progressiveSpeed} onValueChange={setProgressiveSpeed} trackColor={{ true: '#E53935', false: colors.border }} thumbColor="#FFF" style={{ transform: [{ scaleX: 0.8 }, { scaleY: 0.8 }] }} />
                   </View>
                 </View>
                 {progressiveSpeed ? (
                   <View style={{ alignItems: 'center', width: '100%', paddingHorizontal: 15, marginTop: 10 }}>
                     <MultiSlider values={[Number(wpm), Number(targetWpm)]} sliderLength={screenWidth - 90} onValuesChange={(values) => { setWpm(values[0]); setTargetWpm(values[1]); }} min={150} max={800} step={25} allowOverlap={false} snapped minMarkerOverlapDistance={30} selectedStyle={{ backgroundColor: '#E53935' }} unselectedStyle={{ backgroundColor: colors.border }} markerStyle={{ backgroundColor: colors.uiText, height: 18, width: 18, borderRadius: 9, elevation: 3 }} trackStyle={{ height: 4, borderRadius: 2 }} />
                     <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: -5 }}><Text style={{ fontSize: 10, color: colors.uiText, opacity: 0.7 }}>{t.start}: {wpm}</Text><Text style={{ fontSize: 10, color: colors.uiText, opacity: 0.7 }}>{t.target}: {targetWpm}</Text></View>
                   </View>
                 ) : (
                   <Slider style={styles.wpmSlider} minimumValue={150} maximumValue={800} step={25} value={Number(wpm)} onValueChange={setWpm} minimumTrackTintColor={colors.uiText} maximumTrackTintColor={colors.border} thumbTintColor={colors.uiText} />
                 )}
              </View>
              <View style={styles.bottomActions}>
                <TouchableOpacity onPress={handleStop} style={[styles.secondaryBtn, { borderColor: colors.border }]}><Ionicons name="stop" size={24} color={colors.uiText} /></TouchableOpacity>
                {/* ANIM 3: spring scale on play/pause */}
                <Animated.View style={{ transform: [{ scale: playBtnScale }] }}>
                  <TouchableOpacity onPress={() => { triggerPlaySpring(); setIsPaused(!isPaused); setResumeCountdown(0); }} style={[styles.primaryBtn, { backgroundColor: colors.uiText }]}><Ionicons name={isPaused ? "play" : "pause"} size={36} color={colors.bg} /></TouchableOpacity>
                </Animated.View>
                <TouchableOpacity onPress={() => { if (!showContext) setIsPaused(true); setShowContext(!showContext); }} style={[styles.contextBtn, { borderColor: colors.border, backgroundColor: showContext ? 'rgba(150,150,150,0.1)' : 'transparent' }]}><Ionicons name="eye-outline" size={28} color={colors.uiText} /></TouchableOpacity>
              </View>
            </View>
          </View>
        </>
      ) : (
        <View style={styles.libraryContainer}>
          {/* ── Header ── */}
          <View style={styles.libraryHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Image source={require('../assets/splash.png')} style={{ width: 34, height: 34, marginRight: 12, borderRadius: 8, resizeMode: 'cover' }} />
              <Text style={[styles.libraryTitle, { color: colors.text }]}>{t.library}</Text>
            </View>
            <TouchableOpacity onPress={() => setIsSettingsVisible(true)} style={styles.librarySettings}>
              <Ionicons name="settings-sharp" size={24} color={colors.uiText} />
            </TouchableOpacity>
          </View>

          {library.length === 0 ? (
            /* ── Empty state ── */
            <View style={{ flex: 1 }}>
              <View style={StyleSheet.absoluteFill}>
                {[1, 2, 3, 4].map(i => <View key={i} style={[styles.emptyShelfLine, { borderBottomColor: colors.shelf }]} />)}
              </View>
              <View style={styles.emptyState}>
                <Text style={[styles.emptyStateText, { color: colors.uiText, opacity: 0.6, fontSize: 16 }]}>{t.noBooks}</Text>
                {/* Free books link in empty state */}
                <TouchableOpacity
                  style={[styles.freeBooksBtn, { borderColor: colors.border }]}
                  onPress={() => Linking.openURL(lang === 'es' ? 'https://www.elejandria.com/' : 'https://www.gutenberg.org/')}
                >
                  <Ionicons name="earth-outline" size={14} color="#E53935" style={{ marginRight: 5 }} />
                  <Text style={styles.freeBooksText}>{t.freeBooks}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            /* ── Book grid — pairs rendered manually for full shelf control ── */
            <ScrollView contentContainerStyle={styles.libraryList}>
              {Array.from({ length: Math.ceil(library.length / 2) }, (_, rowIdx) => {
                const pair = library.slice(rowIdx * 2, rowIdx * 2 + 2);
                return (
                  <View key={rowIdx}>
                    {/* Books row */}
                    <View style={styles.booksRow}>
                      {pair.map(item => {
                        const coverColors = getBookCoverColors(item.id);
                        return (
                          <TouchableOpacity
                            key={item.id}
                            style={styles.bookCard}
                            onPress={() => openBook(item)}
                            onLongPress={() => deleteBook(item.id)}
                            activeOpacity={0.85}
                          >
                            {/* Flat offset shadow behind the cover */}
                            <View style={[styles.bookFlatShadow, { backgroundColor: colors.flatShadow }]} />
                            <View style={[styles.bookCover, { backgroundColor: coverColors.bg, borderColor: 'rgba(0,0,0,0.2)' }]}>
                              <View style={[styles.tomeSpine, { backgroundColor: 'rgba(0,0,0,0.18)' }]} />
                              <View style={styles.coverTopGlow} />
                              <View style={styles.coverBottomShadow} />
                              <Text style={[styles.bookCoverTitle, { color: coverColors.text }]} numberOfLines={4}>{item.name}</Text>
                              <View style={styles.bookmarkRibbon}>
                                <Text style={styles.bookmarkRibbonChapter}>{getRibbonLabel(item.displayChapter, item.currentChapter)}</Text>
                                <View style={[styles.bookmarkCutout, { borderBottomColor: coverColors.bg }]} />
                              </View>
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                      {/* Spacer if odd row */}
                      {pair.length < 2 && <View style={styles.bookCard} />}
                    </View>

                    {/* 3-layer shelf: surface + front face + flat shadow */}
                    <View style={[styles.shelfSurface, { backgroundColor: colors.shelf }]} />
                    <View style={[styles.shelfFace,    { backgroundColor: colors.shelfFace }]} />
                    <View style={[styles.shelfShadow,  { backgroundColor: colors.flatShadow }]} />
                  </View>
                );
              })}

              {/* Free books link */}
              <TouchableOpacity
                style={[styles.freeBooksRow, { borderTopColor: colors.border }]}
                onPress={() => Linking.openURL(lang === 'es' ? 'https://www.elejandria.com/' : 'https://www.gutenberg.org/')}
              >
                <Ionicons name="earth-outline" size={14} color="#E53935" style={{ marginRight: 5 }} />
                <Text style={styles.freeBooksText}>{t.freeBooks}</Text>
              </TouchableOpacity>
            </ScrollView>
          )}

          {/* ── FAB ── */}
          <Animated.View style={[styles.fabContainer, { transform: [{ scale: pulseAnim }] }]}>
            <TouchableOpacity style={styles.fab} onPress={importNewBook}>
              <Ionicons name="add" size={28} color="#FFFFFF" />
              <Text style={styles.fabEpubLabel}>.epub</Text>
            </TouchableOpacity>
          </Animated.View>

          {/* Arrow hint when empty */}
          {library.length === 0 && (
            <Animated.View style={[styles.tutorialContainer, { opacity: fadeAnim }]}>
              <Text style={[styles.tutorialText, { color: colors.text }]}>{t.add}</Text>
              <Ionicons name="arrow-down" size={30} color={colors.text} style={{ transform: [{ rotate: '-30deg' }], marginTop: 5 }} />
            </Animated.View>
          )}

          {/* Long-press-to-delete hint — only when books exist */}
          {library.length > 0 && (
            <View style={styles.longPressHint}>
              <Text style={[styles.longPressHintText, { color: colors.uiText }]}>{t.longPress}</Text>
            </View>
          )}
        </View>
      )}

      {/* ─── CHAPTERS MODAL ─── */}
      <Modal visible={isChaptersVisible} animationType="slide" transparent={true} onRequestClose={() => setIsChaptersVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setIsChaptersVisible(false)}>
          <Pressable style={[styles.modalContent, { backgroundColor: colors.surface }]} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHandleContainer}><View style={styles.modalHandle} /></View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}>
              <Text style={[styles.sectionTitle, { color: colors.uiText }]}>{t.toc}</Text>
              <TouchableOpacity onPress={() => setInfoExpanded(!infoExpanded)} style={[styles.chapterItem, { borderBottomColor: colors.border }]}><Text style={[styles.chapterItemTitle, { color: colors.text, opacity: 0.6 }]}>{infoExpanded ? '▼' : '▶'} {t.frontMatter}</Text></TouchableOpacity>
              {infoExpanded && chapters.map((c, i) => !c.isMain && (
                <TouchableOpacity key={i} onPress={() => loadChapter(chapters, i)} style={[styles.chapterItem, { paddingLeft: 30, borderBottomColor: colors.border }]}><View style={{ flex: 1 }}><Text style={[styles.chapterItemTitle, { color: i === currentChapterIndex ? '#E53935' : colors.text, fontSize: 14 }]}>{getTranslatedLabel(c.label)}</Text><Text style={[styles.chapterItemWords, { color: colors.uiText }]}>{c.wordCount} {t.words} (~{Math.ceil(c.wordCount / 250)} {t.pages})</Text></View></TouchableOpacity>
              ))}
              {chapters.map((c, i) => c.isMain && (
                <TouchableOpacity key={i} onPress={() => loadChapter(chapters, i)} style={[styles.chapterItem, { borderBottomColor: colors.border }]}><View style={{ flex: 1 }}><Text style={[styles.chapterItemTitle, { color: i === currentChapterIndex ? '#E53935' : colors.text }]}>{getTranslatedLabel(c.label)}</Text><Text style={[styles.chapterItemWords, { color: colors.uiText }]}>{c.wordCount} {t.words} (~{Math.ceil(c.wordCount / 250)} {t.pages})</Text></View>{i === currentChapterIndex && <Ionicons name="play" size={18} color="#E53935" />}</TouchableOpacity>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ─── SETTINGS MODAL ─── */}
      {/* FIX: replaced ScrollView with View; compacted all spacing so everything fits on one screen */}
      <Modal visible={isSettingsVisible} animationType="slide" transparent={true} onRequestClose={() => setIsSettingsVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setIsSettingsVisible(false)}>
          <Pressable style={[styles.settingsModalContent, { backgroundColor: colors.surface }]} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHandleContainer}><View style={styles.modalHandle} /></View>

            <View style={styles.sheetContent}>
              <Text style={[styles.sectionTitle, { color: colors.uiText }]}>{t.settings}</Text>

              {/* ORP preview */}
              <View style={[styles.previewContainer, { borderColor: colors.border }]}>
                {renderWordWithORP("Texto")}
              </View>

              {/* Theme */}
              <View style={styles.settingRow}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>{t.theme}</Text>
                <View style={styles.themeSelector}>
                  {['light', 'sepia', 'dark'].map(th => (
                    <TouchableOpacity key={th} onPress={() => setTheme(th as any)} style={[styles.themeCircle, { backgroundColor: th === 'light' ? '#FFF' : th === 'sepia' ? '#F4ECD8' : '#1E1E1E', borderColor: theme === th ? '#E53935' : colors.border, borderWidth: 2 }]} />
                  ))}
                </View>
              </View>

              {/* Font size */}
              <View style={styles.settingRow}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>{t.fontSize}</Text>
                <View style={styles.fontButtons}>
                  {/* FIX: max font is now 44 to prevent long-word overflow */}
                  <TouchableOpacity onPress={() => setFontSize(f => Math.max(24, f - 4))} style={styles.fontBtn}><Text style={{ color: colors.text, fontWeight: 'bold' }}>A-</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => setFontSize(f => Math.min(44, f + 4))} style={styles.fontBtn}><Text style={{ color: colors.text, fontWeight: 'bold' }}>A+</Text></TouchableOpacity>
                </View>
              </View>

              <View style={[styles.separator, { backgroundColor: colors.border }]} />

              {/* Toggles — one per row */}
              <View style={styles.settingRow}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>{t.centerHighlight}</Text>
                <Switch value={showHighlight} onValueChange={setShowHighlight} trackColor={{ true: '#E53935', false: colors.border }} thumbColor="#FFF" style={styles.scaledSwitch} />
              </View>
              <View style={styles.settingRow}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>{t.pauses}</Text>
                <Switch value={punctuationPauses} onValueChange={setPunctuationPauses} trackColor={{ true: '#E53935', false: colors.border }} thumbColor="#FFF" style={styles.scaledSwitch} />
              </View>
              <View style={styles.settingRow}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>{t.smoothStart}</Text>
                <Switch value={slowStart} onValueChange={setSlowStart} trackColor={{ true: '#E53935', false: colors.border }} thumbColor="#FFF" style={styles.scaledSwitch} />
              </View>

              {/* FIX: Acceleration level 1–10 (replaces progressiveRamp).
                  Higher value = fewer words to ramp = faster acceleration. */}
              <View style={styles.settingRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name="trending-up" size={16} color={colors.uiText} style={{ marginRight: 6 }} />
                  <View>
                    <Text style={[styles.settingLabel, { color: colors.text, marginBottom: 0 }]}>{t.accelCurve}</Text>
                    <Text style={{ fontSize: 10, color: colors.uiText }}>{t.wordsToTarget}</Text>
                  </View>
                </View>
                <View style={[styles.capsule, { borderColor: colors.border }]}>
                  <TouchableOpacity onPress={() => setAccelLevel(l => Math.max(1, l - 1))} style={styles.capsuleBtn}>
                    <Text style={{ color: colors.text, fontWeight: 'bold' }}>-</Text>
                  </TouchableOpacity>
                  <Text style={[styles.capsuleText, { color: colors.text }]}>{accelLevel}</Text>
                  <TouchableOpacity onPress={() => setAccelLevel(l => Math.min(10, l + 1))} style={styles.capsuleBtn}>
                    <Text style={{ color: colors.text, fontWeight: 'bold' }}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Language */}
              <View style={styles.settingRow}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>{t.language}</Text>
                <View style={[styles.capsule, { borderColor: colors.border }]}>
                  <TouchableOpacity onPress={() => setLang('es')} style={[styles.capsuleBtn, lang === 'es' && { backgroundColor: '#E53935' }]}><Text style={{ color: lang === 'es' ? '#FFF' : colors.text, fontWeight: 'bold' }}>ESP</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => setLang('en')} style={[styles.capsuleBtn, lang === 'en' && { backgroundColor: '#E53935' }]}><Text style={{ color: lang === 'en' ? '#FFF' : colors.text, fontWeight: 'bold' }}>ENG</Text></TouchableOpacity>
                </View>
              </View>

              {/* Get books link */}
              <TouchableOpacity style={styles.getBooksBtn} onPress={() => Linking.openURL(lang === 'es' ? 'https://www.elejandria.com/' : 'https://www.gutenberg.org/')}>
                <Text style={{ color: '#E53935', fontWeight: 'bold', fontSize: 14 }}>{t.getBooks}</Text>
              </TouchableOpacity>
            </View>

            {/* Tutorial step 4 overlay (inside settings) */}
            {tutorialStep === 4 && (
              <View style={[StyleSheet.absoluteFill, { zIndex: 2000, justifyContent: 'center', alignItems: 'flex-start', paddingLeft: 20 }]} pointerEvents="none">
                <View style={[styles.tooltipBox, { maxWidth: '70%', backgroundColor: 'rgba(229, 57, 53, 0.95)', borderColor: '#FFF' }]}>
                  <Text style={[styles.tooltipText, { fontWeight: 'bold' }]}>{t.tut4}</Text>
                </View>
              </View>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1000, justifyContent: 'center', alignItems: 'center' },
  loadingBox: { padding: 30, borderRadius: 16, borderWidth: 1, alignItems: 'center', maxWidth: '80%' },
  loadingText: { marginTop: 20, fontSize: 16, fontWeight: 'bold', fontFamily: 'serif' },
  loadingSubtext: { marginTop: 8, fontSize: 12, textAlign: 'center' },
  libraryContainer: { flex: 1, position: 'relative' },
  libraryHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingTop: 30, paddingBottom: 10 },
  libraryTitle: { fontSize: 26, fontWeight: 'bold', fontFamily: 'serif' },
  librarySettings: { padding: 10 },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyStateText: { fontFamily: 'serif', marginTop: -40 },
  emptyShelfLine: { height: 160, borderBottomWidth: 10, marginTop: 35, marginHorizontal: 20 },
  libraryList: { paddingHorizontal: 20, paddingBottom: 100, paddingTop: 16 },
  booksRow: { flexDirection: 'row', justifyContent: 'space-around', paddingBottom: 0 },
  // Old shelfRow kept for empty state lines
  shelfRow: { justifyContent: 'space-around', borderBottomWidth: 10, paddingBottom: 5, marginBottom: 35 },
  bookCard: { width: 120, position: 'relative', alignItems: 'center', paddingBottom: 6 },
  // Flat hard shadow — offset View placed behind the cover
  bookFlatShadow: { position: 'absolute', top: 5, left: 14, width: 110, height: 160, borderRadius: 4 },
  bookCover: { width: 110, height: 160, borderRadius: 4, borderWidth: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 15, position: 'relative', overflow: 'hidden' },
  // 3-layer shelf
  shelfSurface: { height: 10, marginHorizontal: -20, marginBottom: 0 },
  shelfFace:    { height: 5,  marginHorizontal: -20, marginBottom: 0, opacity: 0.85 },
  shelfShadow:  { height: 5,  marginHorizontal: -20, marginBottom: 28, opacity: 0.35 },
  tomeSpine: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 14, borderRightWidth: 1, borderRightColor: 'rgba(0,0,0,0.25)' },
  // Subtle light-catching top edge
  coverTopGlow: { position: 'absolute', top: 0, left: 14, right: 0, height: 18, backgroundColor: 'rgba(255,255,255,0.07)' },
  // Bottom shadow vignette for depth
  coverBottomShadow: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 40, backgroundColor: 'rgba(0,0,0,0.18)' },
  bookCoverTitle: { fontSize: 11, fontWeight: 'bold', textAlign: 'center', fontFamily: 'serif', opacity: 0.92, letterSpacing: 0.4, zIndex: 1 },
  // Ribbon: fixed width, single large number, never wraps
  bookmarkRibbon: { position: 'absolute', top: -2, right: 10, backgroundColor: '#8B0000', paddingTop: 6, paddingBottom: 14, width: 28, alignItems: 'center' },
  bookmarkRibbonChapter: { color: '#FFF', fontSize: 11, fontWeight: 'bold', textAlign: 'center', letterSpacing: 0.5 },
  bookmarkCutout: { position: 'absolute', bottom: 0, width: 0, height: 0, borderLeftWidth: 14, borderRightWidth: 14, borderBottomWidth: 6, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  // Free books link
  freeBooksBtn: { flexDirection: 'row', alignItems: 'center', marginTop: 18, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1 },
  freeBooksRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 14, marginTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  freeBooksText: { color: '#E53935', fontWeight: 'bold', fontSize: 13 },
  // FAB hint label
  fabContainer: { position: 'absolute', bottom: 30, right: 30, zIndex: 50, alignItems: 'flex-end' },
  fab: { width: 66, height: 66, borderRadius: 33, backgroundColor: '#E53935', justifyContent: 'center', alignItems: 'center', elevation: 0, shadowColor: '#000', shadowOffset: { width: 4, height: 4 }, shadowOpacity: 0.35, shadowRadius: 0 },
  fabEpubLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 9, fontWeight: '700', letterSpacing: 0.5, marginTop: 1 },
  // Long press hint bottom-left
  longPressHint: { position: 'absolute', bottom: 38, left: 24, zIndex: 40 },
  longPressHintText: { fontSize: 10, opacity: 0.4 },
  tutorialContainer: { position: 'absolute', bottom: 105, right: 35, alignItems: 'center' },
  tutorialText: { fontFamily: 'serif', fontSize: 14, fontWeight: 'bold' },

  // FIX: reader header uses a flex row instead of absolute-positioned buttons
  headerReader: { paddingTop: 10, paddingHorizontal: 4 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  headerBtn: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  chapterHeader: { flex: 1, textAlign: 'center', fontSize: 13, fontWeight: '700' },

  topProgressContainer: { paddingHorizontal: 8, alignItems: 'center' },
  topSlider: { width: '100%', height: 10 },
  progressText: { fontSize: 10, fontWeight: '800', opacity: 0.4, marginTop: 2 },
  readerContainer: { flex: 1, justifyContent: 'space-between', paddingBottom: 30 },
  wordContainer: { flex: 1, justifyContent: 'center', position: 'relative' },
  wordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  leftText: { flex: 1, textAlign: 'right', fontFamily: 'serif' },
  centerText: { fontWeight: 'bold', fontFamily: 'serif' },
  rightText: { flex: 1, textAlign: 'left', fontFamily: 'serif' },
  adjacentText: { position: 'absolute', fontFamily: 'serif' },
  // Context mode
  contextPanel: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, marginTop: 2, marginHorizontal: 0, borderTopWidth: 0, borderWidth: 0, borderBottomWidth: 1 },
  contextHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  contextHeaderTitle: { flex: 1, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  contextHeaderPos: { fontSize: 11, opacity: 0.5, marginRight: 12 },
  contextCloseBtn: { padding: 4 },
  contextScrollContent: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 40 },
  contextWordWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  contextWord: { fontSize: 15, fontFamily: 'serif', lineHeight: 26 },
  readerControls: { paddingHorizontal: 30, zIndex: 30 },
  wpmContainer: { width: '100%', marginBottom: 15 },
  wpmHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5, paddingHorizontal: 10 },
  progressiveToggle: { flexDirection: 'row', alignItems: 'center' },
  wpmSlider: { width: '100%', height: 40 },
  sliderNumber: { fontSize: 14, fontWeight: 'bold' },
  bottomActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  primaryBtn: { width: 80, height: 80, borderRadius: 40, justifyContent: 'center', alignItems: 'center' },
  contextBtn: { width: 55, height: 55, borderRadius: 28, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  secondaryBtn: { width: 55, height: 55, borderRadius: 28, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 25, borderTopRightRadius: 25, maxHeight: '85%', minHeight: '40%' },
  // FIX: settings modal uses auto height (no scroll), slightly narrower max height
  settingsModalContent: { borderTopLeftRadius: 25, borderTopRightRadius: 25, overflow: 'hidden' },
  modalHandleContainer: { width: '100%', height: 28, alignItems: 'center', justifyContent: 'center' },
  modalHandle: { width: 40, height: 5, backgroundColor: '#D1D1D6', borderRadius: 3 },

  // FIX: compact sheetContent - tighter padding so everything fits without scrolling
  sheetContent: { paddingHorizontal: 22, paddingBottom: 10 },
  sectionTitle: { fontSize: 13, fontWeight: 'bold', marginTop: 2, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 },
  previewContainer: { height: 56, borderRadius: 12, borderWidth: 1, marginBottom: 10, justifyContent: 'center', backgroundColor: 'rgba(150,150,150,0.05)' },
  settingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  settingLabel: { fontSize: 15, fontWeight: '600' },
  themeSelector: { flexDirection: 'row', gap: 10 },
  themeCircle: { width: 30, height: 30, borderRadius: 15 },
  fontButtons: { flexDirection: 'row', gap: 10 },
  fontBtn: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 8, backgroundColor: 'rgba(150,150,150,0.1)' },
  chapterItem: { paddingVertical: 18, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center' },
  chapterItemTitle: { fontSize: 16, fontWeight: '600' },
  chapterItemWords: { fontSize: 12, opacity: 0.6 },
  capsule: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  capsuleBtn: { paddingHorizontal: 14, paddingVertical: 7, backgroundColor: 'rgba(150,150,150,0.1)' },
  capsuleText: { paddingHorizontal: 10, fontWeight: 'bold', fontSize: 14, minWidth: 30, textAlign: 'center' },
  separator: { height: 1, width: '100%', marginVertical: 8, opacity: 0.2 },

  scaledSwitch: { transform: [{ scale: 0.8 }] },
  getBooksBtn: { alignItems: 'center', marginTop: 8, paddingVertical: 10 },
  tooltipBox: { position: 'absolute', backgroundColor: 'rgba(20,20,20,0.95)', padding: 20, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  tooltipText: { color: '#FFF', fontSize: 15, lineHeight: 22, fontFamily: 'serif' },
  tooltipBtn: { marginTop: 15, backgroundColor: '#E53935', alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 6 },
  tooltipBtnText: { color: '#FFF', fontWeight: 'bold' },
  gestureRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 15, width: '100%' },
  gestureIcon: { width: 35, textAlign: 'center' },
  gestureText: { color: '#FFF', fontSize: 15, fontFamily: 'serif', flex: 1 },
  animatedWpmBox: { backgroundColor: '#1E1E1E', paddingVertical: 10, paddingHorizontal: 25, borderRadius: 8, marginVertical: 15, alignItems: 'center', borderColor: '#E53935', borderWidth: 1, flexDirection: 'row' },
  animatedWpmNumber: { color: '#E53935', fontSize: 28, fontWeight: 'bold' },
  animatedWpmLabel: { fontSize: 14, color: '#FFF', fontWeight: 'normal' }
});