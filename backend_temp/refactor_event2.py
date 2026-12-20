import re

filepath = 'c:/Users/Marihuana/Downloads/BOT CRM/components/EventCreator.tsx'
with open(filepath, 'r', encoding='utf-8') as f:
    content = f.read()

STATE_ADDITIONS = """
  const [mode, setMode] = useState<'single'|'vary'>('single');
  const [chapters, setChapters] = useState<any[]>([]);
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);

  const syncCurrentToChapter = (chaptersList: any[], currentIndex: number) => {
     if (chaptersList.length === 0) return chaptersList;
     const current = { eventDate, eventTime, repeat, eventName, repeatCount, repeatInfinite, texts, images, videos, audios, documents, paymentEnabled, paymentData, paymentImage, existingPaymentImageUrl };
     const copy = [...chaptersList];
     copy[currentIndex] = { ...copy[currentIndex], ...current };
     return copy;
  };

  const loadChapter = (chapter: any) => {
      setEventDate(chapter.eventDate);
      setEventTime(chapter.eventTime);
      setRepeat(chapter.repeat);
      setEventName(chapter.eventName);
      setRepeatCount(chapter.repeatCount);
      setRepeatInfinite(chapter.repeatInfinite);
      setTexts(chapter.texts);
      setImages(chapter.images);
      setVideos(chapter.videos);
      setAudios(chapter.audios);
      setDocuments(chapter.documents);
      setPaymentEnabled(chapter.paymentEnabled);
      setPaymentData(chapter.paymentData);
      setPaymentImage(chapter.paymentImage);
      setExistingPaymentImageUrl(chapter.existingPaymentImageUrl);
  };

  const switchChapter = (newIndex: number) => {
      const syncedChapters = syncCurrentToChapter(chapters, activeChapterIndex);
      setChapters(syncedChapters);
      setActiveChapterIndex(newIndex);
      loadChapter(syncedChapters[newIndex]);
  };

  const addChapter = () => {
      let syncedChapters = chapters;
      if (chapters.length > 0) {
          syncedChapters = syncCurrentToChapter(chapters, activeChapterIndex);
      }
      
      const lastDate = eventDate;
      const lastTime = eventTime;
      const now = new Date(`${lastDate}T${lastTime}`);
      if (isNaN(now.getTime())) {
         now.setTime(Date.now());
      }
      now.setMinutes(now.getMinutes() + 1);

      const newChapter = {
        id: `cap_${Date.now()}_${syncedChapters.length}`,
        name: `Capítulo ${syncedChapters.length + 1}`,
        eventDate: now.toISOString().split('T')[0],
        eventTime: now.toTimeString().split(' ')[0].slice(0, 5),
        repeat: 'none',
        eventName: '',
        repeatCount: 1,
        repeatInfinite: false,
        texts: [{ id: `txt_${Date.now()}`, text: '' }],
        images: [], videos: [], audios: [], documents: [],
        paymentEnabled: false,
        paymentData: { name: '', bank: '', cci: '', accountNumber: '', url: '', mode: 'text', linkType: 'custom', phoneNumber: '' },
        paymentImage: null,
        existingPaymentImageUrl: null
      };

      // Si es el primer capitulo que creamos, metemos el estado actual tmb como cap 1
      if (syncedChapters.length === 0) {
         const currentChapter = {
            id: `cap_first_${Date.now()}`,
            name: `Capítulo 1`,
            eventDate, eventTime, repeat, eventName, repeatCount, repeatInfinite, texts, images, videos, audios, documents, paymentEnabled, paymentData, paymentImage, existingPaymentImageUrl
         };
         newChapter.name = `Capítulo 2`;
         syncedChapters = [currentChapter];
      }

      const newChapters = [...syncedChapters, newChapter];
      setChapters(newChapters);
      setActiveChapterIndex(newChapters.length - 1);
      loadChapter(newChapter);
      setMode('vary');
  };
"""

content = content.replace("const [showAudioRecorder, setShowAudioRecorder] = useState(false);", "const [showAudioRecorder, setShowAudioRecorder] = useState(false);\n" + STATE_ADDITIONS)

UI_TABS = """
          {/* Tabs */}
          {!editEvent && (
            <div className="flex items-center gap-2 px-4 py-3 border-b border-[#1a1a1a] bg-[#0d0f0f] overflow-x-auto shrink-0">
              <div className="flex bg-[#1a1a1a] rounded p-1 mr-2 shrink-0">
                <button 
                  onClick={() => {
                    setMode('single');
                    if(chapters.length > 0) {
                      loadChapter(chapters[0]);
                      setActiveChapterIndex(0);
                    }
                  }}
                  className={`px-3 py-1.5 rounded text-xs font-bold uppercase transition-colors ${mode === 'single' ? 'bg-[#00a884] text-white' : 'text-white/50 hover:text-white'}`}
                >
                  Repetir
                </button>
                <button 
                  onClick={() => {
                    if(mode !== 'vary') {
                      if(chapters.length === 0) addChapter();
                      else { setMode('vary'); loadChapter(chapters[activeChapterIndex]); }
                    }
                  }}
                  className={`px-3 py-1.5 rounded text-xs font-bold uppercase transition-colors ${mode === 'vary' ? 'bg-[#00a884] text-white' : 'text-white/50 hover:text-white'}`}
                >
                  Variar Capítulo
                </button>
              </div>

              {mode === 'vary' && (chapters.length > 0 ? chapters : [{id:1, name:'Capítulo 1'}]).map((cap: any, i: number) => (
                <button
                  key={cap.id}
                  onClick={() => switchChapter(i)}
                  className={`shrink-0 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                    activeChapterIndex === i 
                      ? 'bg-[#2a3942] text-[#00a884] shadow-sm' 
                      : 'text-white/60 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {cap.name}
                </button>
              ))}

              {mode === 'vary' && chapters.length < 10 && (
                <button 
                  onClick={addChapter}
                  className="shrink-0 p-1.5 rounded-full bg-white/5 hover:bg-white/10 transition-colors ml-1"
                >
                  <Plus className="w-4 h-4 text-[#00a884]" />
                </button>
              )}
            </div>
          )}
"""

content = content.replace("</button>\n          </div>\n\n          {/* Content */}", "</button>\n          </div>\n" + UI_TABS + "\n          {/* Content */}")

# Replace the save logic
HANDLE_SEND_REPLACE = """
  const handleSend = async () => {
    let chaptersToProcess = [];
    
    if (mode === 'single') {
       const error = validateEvent();
       if (error) { alert(error); return; }
       chaptersToProcess = [{
          eventDate, eventTime, repeat, eventName, repeatCount, repeatInfinite, texts, images, videos, audios, documents, paymentEnabled, paymentData, paymentImage, existingPaymentImageUrl
       }];
    } else {
       const synced = syncCurrentToChapter(chapters, activeChapterIndex);
       chaptersToProcess = synced;
       
       // Validación simple para "Variar"
       for (let i = 0; i < chaptersToProcess.length; i++) {
          const cap = chaptersToProcess[i];
          const hasContent = (cap.texts && cap.texts.some((t:any)=>t.text.trim())) || cap.images.length > 0 || cap.videos.length > 0 || cap.audios.length > 0 || cap.documents.length > 0 || cap.paymentEnabled;
          if (!hasContent) {
             alert(`El ${cap.name} está vacío. Agrega contenido.`);
             return;
          }
       }
       
       for (let i = 1; i < chaptersToProcess.length; i++) {
          const prevTime = new Date(`${chaptersToProcess[i-1].eventDate}T${chaptersToProcess[i-1].eventTime}`).getTime();
          const currTime = new Date(`${chaptersToProcess[i].eventDate}T${chaptersToProcess[i].eventTime}`).getTime();
          if (currTime <= prevTime) {
             alert(`El ${chaptersToProcess[i].name} debe tener una fecha/hora mayor al capítulo anterior.`);
             return;
          }
       }
    }

    setIsUploading(true);
    try {
      const uploadFile = async (file?: File, type?: string, existingUrl?: string): Promise<string> => {
        if (existingUrl) return existingUrl;
        if (!file) throw new Error('No hay archivo ni URL existente');

        const formData = new FormData();
        formData.append('file', file);
        
        const res = await fetch(`${API_BASE_URL}/upload`, {
          method: 'POST',
          body: formData
        });
        
        if (!res.ok) throw new Error('Error al subir archivo');
        const data = await res.json();
        const relativeUrl = data.url;
        if (!relativeUrl) return URL.createObjectURL(file);
        
        const serverBase = API_BASE_URL.replace('/api', '');
        return relativeUrl.startsWith('http') ? relativeUrl : `${serverBase}${relativeUrl}`;
      };

      for(const cap of chaptersToProcess) {
          const scheduledTimestamp = new Date(`${cap.eventDate}T${cap.eventTime}`).getTime();

          const uploadedImages = cap.images.length > 0 ? await Promise.all(cap.images.map(async (img:any) => ({
            url: await uploadFile(img.file, 'image', img.url),
            name: img.file?.name || (img.url?.split('/').pop()) || 'image',
            mime: img.file?.type || 'image/jpeg',
            message: img.message.trim() || undefined
          }))) : undefined;

          const uploadedVideos = cap.videos.length > 0 ? await Promise.all(cap.videos.map(async (vid:any) => ({
            url: await uploadFile(vid.file, 'video', vid.url),
            name: vid.file?.name || (vid.url?.split('/').pop()) || 'video',
            mime: vid.file?.type || 'video/mp4',
            message: vid.message.trim() || undefined
          }))) : undefined;

          const uploadedAudios = cap.audios.length > 0 ? await Promise.all(cap.audios.map(async (aud:any) => ({
            url: await uploadFile(aud.file, 'audio', aud.url),
            name: aud.file?.name || (aud.url?.split('/').pop()) || 'audio',
            mime: aud.file?.type || 'audio/mpeg',
            message: aud.message.trim() || undefined
          }))) : undefined;

          const uploadedDocuments = cap.documents.length > 0 ? await Promise.all(cap.documents.map(async (doc:any) => ({
            url: await uploadFile(doc.file, 'document', doc.url),
            name: doc.file?.name || (doc.url?.split('/').pop()) || 'document',
            mime: doc.file?.type || 'application/octet-stream',
            size: doc.file?.size || 0,
            message: doc.message.trim() || undefined
          }))) : undefined;

          let uploadedPaymentUrl = cap.existingPaymentImageUrl || undefined;
          let paymentMime = cap.paymentImage?.type || (cap.existingPaymentImageUrl?.endsWith('.gif') ? 'image/gif' : 'image/jpeg');

          if (cap.paymentEnabled && cap.paymentImage) {
            uploadedPaymentUrl = await uploadFile(cap.paymentImage, 'image');
            paymentMime = cap.paymentImage.type;
          }

          const filteredTexts = cap.texts.filter((t:any) => t.text.trim());

          const event: ScheduledEvent = {
            id: (editEvent && mode === 'single') ? editEvent.id : `evt_${Date.now()}_${Math.random()}`,
            status: editEvent ? editEvent.status : 'pending',
            userId,
            schedule: {
              name: cap.eventName.trim() || undefined,
              date: cap.eventDate,
              time: cap.eventTime,
              timestamp: scheduledTimestamp,
              repeat: cap.repeat,
              repeatConfig: cap.repeat !== 'none' ? {
                type: cap.repeatInfinite ? 'infinite' : 'count',
                count: cap.repeatInfinite ? undefined : cap.repeatCount,
                total: cap.repeatInfinite ? undefined : cap.repeatCount
              } : undefined,
              isPaused: editEvent ? editEvent.schedule.isPaused : false
            },
            content: {
              text: filteredTexts[0]?.text.trim() || undefined,
              texts: filteredTexts.map((t:any) => t.text.trim()),
              images: uploadedImages,
              videos: uploadedVideos,
              audios: uploadedAudios,
              documents: uploadedDocuments,
              paymentFormat: cap.paymentEnabled ? {
                enabled: true,
                media: uploadedPaymentUrl ? {
                  type: paymentMime.includes('gif') ? 'gif' : 'image',
                  url: uploadedPaymentUrl,
                  mime: paymentMime
                } : undefined,
                data: cap.paymentData
              } : undefined,
              interactive: (cap.paymentEnabled && cap.paymentData.mode === 'url') ? {
                type: 'cta_url',
                body: { text: "Haz clic para pagar" },
                action: {
                  name: 'cta_url',
                  parameters: {
                    display_text: (cap.paymentData.linkType === 'yape' ? 'Pagar con Yape' : cap.paymentData.linkType === 'plin' ? 'Pagar con Plin' : `Pagar en ${cap.paymentData.bank.trim()}`).substring(0, 20),
                    url: cap.paymentData.url.trim()
                  }
                }
              } : undefined
            },
            createdAt: Date.now()
          };

          onSend(event);
      }
      onClose();
    } catch (err: any) {
      console.error("Error al preparar evento programado:", err);
      alert("Error al subir archivos. Revisa tu conexión.");
    } finally {
      setIsUploading(false);
    }
  };
"""

# Extract the handleSend block boundary
start_idx = content.find("const handleSend = async () => {")
end_idx = content.find("return (", start_idx)

content = content[:start_idx] + HANDLE_SEND_REPLACE + "\n  " + content[end_idx:]

with open(filepath, 'w', encoding='utf-8') as f:
    f.write(content)

print('EventCreator rewritten successfully (v2).')
