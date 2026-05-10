import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import JSZip from 'jszip';
import { Alert } from 'react-native';
import { DOMParser } from '@xmldom/xmldom';

export interface ParsedChapter {
  text: string;
  wordCount: number;
  label: string;
  isMain: boolean;
}

const decodeHTMLEntities = (text: string) => {
  return text.replace(/&#(\d+);/g, (m, dec) => String.fromCharCode(dec))
             .replace(/&#x([a-fA-F0-9]+);/g, (m, hex) => String.fromCharCode(parseInt(hex, 16)))
             .replace(/&aacute;/gi, 'á').replace(/&eacute;/gi, 'é')
             .replace(/&iacute;/gi, 'í').replace(/&oacute;/gi, 'ó')
             .replace(/&uacute;/gi, 'ú').replace(/&ntilde;/gi, 'ñ')
             .replace(/&iquest;/gi, '¿').replace(/&iexcl;/gi, '¡')
             .replace(/&quot;/gi, '"').replace(/&apos;/gi, "'")
             .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
             .replace(/&amp;/gi, '&').replace(/&hellip;/gi, '...');
};

export const pickAndSaveEpub = async () => {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/epub+zip', 'application/epub', '*/*'],
      copyToCacheDirectory: true,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) return null;

    const asset = result.assets[0];
    const fileName = asset.name || `book_${Date.now()}.epub`;
    
    const permanentUri = `${FileSystem.documentDirectory}${fileName}`;
    await FileSystem.copyAsync({
      from: asset.uri,
      to: permanentUri
    });

    return { uri: permanentUri, name: fileName.replace('.epub', '') };
  } catch (error) {
    Alert.alert('Error', 'No se pudo guardar el libro en la biblioteca.');
    console.error(error);
    return null;
  }
};

export const processEpubFromUri = async (uri: string): Promise<ParsedChapter[] | null> => {
  try {
    const fileBase64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
    const zip = new JSZip();
    const loadedZip = await zip.loadAsync(fileBase64, { base64: true });

    const containerFile = loadedZip.file('META-INF/container.xml');
    if (!containerFile) throw new Error('No se encontró META-INF/container.xml');
    
    const containerXml = await containerFile.async('text');
    const parser = new DOMParser();
    const containerDoc = parser.parseFromString(containerXml, 'text/xml');
    const rootfile = containerDoc.getElementsByTagName('rootfile')[0];
    const opfPath = rootfile?.getAttribute('full-path');
    
    if (!opfPath) throw new Error('No se encontró la ruta del archivo OPF');

    const opfFile = loadedZip.file(opfPath);
    if (!opfFile) throw new Error(`No se encontró el OPF en: ${opfPath}`);
    const opfXml = await opfFile.async('text');
    const opfDoc = parser.parseFromString(opfXml, 'text/xml');

    const manifestItems = opfDoc.getElementsByTagName('item');
    const manifest: Record<string, string> = {};
    for (let i = 0; i < manifestItems.length; i++) {
      const id = manifestItems[i].getAttribute('id');
      const href = manifestItems[i].getAttribute('href');
      if (id && href) manifest[id] = href;
    }

    const spineItems = opfDoc.getElementsByTagName('itemref');
    const chapterPaths: string[] = [];
    const basePath = opfPath.includes('/') ? opfPath.substring(0, opfPath.lastIndexOf('/') + 1) : '';

    for (let i = 0; i < spineItems.length; i++) {
      const idref = spineItems[i].getAttribute('idref');
      if (idref && manifest[idref]) {
        chapterPaths.push(basePath + manifest[idref]);
      }
    }

    const rawChapters: { text: string; wordCount: number }[] = [];
    
    for (const path of chapterPaths) {
      const chapterFile = loadedZip.file(path);
      if (!chapterFile) continue;
      
      const chapterHtml = await chapterFile.async('text');
      
      let cleanText = chapterHtml
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ');
        
      // Decodificamos entidades antes de limpiar espacios
      cleanText = decodeHTMLEntities(cleanText);
      // Eliminamos puntos sueltos y espacios múltiples
      cleanText = cleanText.replace(/\s+\.\s+/g, '. ').replace(/\s+/g, ' ').trim();
        
      if (cleanText.length > 0) {
        rawChapters.push({ text: cleanText, wordCount: cleanText.split(/\s+/).length });
      }

      await new Promise(resolve => setTimeout(resolve, 1));
    }

    if (rawChapters.length === 0) throw new Error('El libro no contiene texto extraíble.');

    let mainCounter = 0;
    const finalChapters: ParsedChapter[] = rawChapters.map((ch, index) => {
      const isMain = ch.wordCount >= 120;
      if (isMain) mainCounter++;
      return {
        text: ch.text,
        wordCount: ch.wordCount,
        isMain: isMain,
        label: isMain ? `Capítulo ${mainCounter}` : `Preliminar ${index + 1}`
      };
    });

    return finalChapters;

  } catch (error: any) {
    Alert.alert('Error de lectura', error.message || 'El archivo está corrupto.');
    console.error(error);
    return null;
  }
};