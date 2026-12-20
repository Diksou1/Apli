import re
import os

filepath = 'c:/Users/Marihuana/Downloads/BOT CRM/components/EventCreator.tsx'
with open(filepath, 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Rename EventCreator to EventChapterForm and add ref forward
content = content.replace('export const EventCreator: React.FC<EventCreatorProps> = ({', 
                          'const EventChapterForm = React.forwardRef<any, EventCreatorProps & { onValidationUpdate: (isValid: boolean) => void }>(({ onClose, onSend, userId, initialData, editEvent, onValidationUpdate }, ref) => {')


# 2. Add useImperativeHandle
handle_send_start = content.find('const handleSend = async () => {')
# Before handleSend, insert useImperativeHandle
imperative_code = """
  React.useImperativeHandle(ref, () => ({
    validate: () => validateEvent() === null,
    getEventData: async () => {
      return await processEventData();
    }
  }));

  // Notificar cuando cambia la validación
  useEffect(() => {
    onValidationUpdate(validateEvent() === null);
  }, [texts, images, videos, audios, documents, paymentEnabled, paymentData, paymentImage, eventDate, eventTime]);

  const processEventData = async (): Promise<ScheduledEvent> => {
    const error = validateEvent();
    if (error) throw new Error(error);
    
    setIsUploading(true);
    try {
      const scheduledTimestamp = new Date(`${eventDate}T${eventTime}`).getTime();

      const uploadFile = async (file?: File, type?: string, existingUrl?: string): Promise<string> => {
        if (existingUrl) return existingUrl;
        if (!file) throw new Error('No hay archivo');
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch(`${API_BASE_URL}/upload`, { method: 'POST', body: formData });
        if (!res.ok) throw new Error('Error al subir');
        const data = await res.json();
        const relativeUrl = data.url;
        if (!relativeUrl) return URL.createObjectURL(file);
        const serverBase = API_BASE_URL.replace('/api', '');
        return relativeUrl.startsWith('http') ? relativeUrl : `${serverBase}${relativeUrl}`;
      };

      // Subir imágenes
      const uploadedImages = images.length > 0 ? await Promise.all(images.map(async img => ({
        url: await uploadFile(img.file, 'image', img.url),
        name: img.file?.name || (img.url?.split('/').pop()) || 'image',
        mime: img.file?.type || 'image/jpeg',
        message: img.message.trim() || undefined
      }))) : undefined;

      // Subir videos
      const uploadedVideos = videos.length > 0 ? await Promise.all(videos.map(async vid => ({
        url: await uploadFile(vid.file, 'video', vid.url),
        name: vid.file?.name || (vid.url?.split('/').pop()) || 'video',
        mime: vid.file?.type || 'video/mp4',
        message: vid.message.trim() || undefined
      }))) : undefined;

      // Subir audios
      const uploadedAudios = audios.length > 0 ? await Promise.all(audios.map(async aud => ({
        url: await uploadFile(aud.file, 'audio', aud.url),
        name: aud.file?.name || (aud.url?.split('/').pop()) || 'audio',
        mime: aud.file?.type || 'audio/mpeg',
        message: aud.message.trim() || undefined
      }))) : undefined;

      // Subir documentos
      const uploadedDocuments = documents.length > 0 ? await Promise.all(documents.map(async doc => ({
        url: await uploadFile(doc.file, 'document', doc.url),
        name: doc.file?.name || (doc.url?.split('/').pop()) || 'document',
        mime: doc.file?.type || 'application/octet-stream',
        size: doc.file?.size || 0,
        message: doc.message.trim() || undefined
      }))) : undefined;

      let uploadedPaymentUrl = existingPaymentImageUrl || undefined;
      let paymentMime = paymentImage?.type || (existingPaymentImageUrl?.endsWith('.gif') ? 'image/gif' : 'image/jpeg');
      if (paymentEnabled && paymentImage) {
        uploadedPaymentUrl = await uploadFile(paymentImage, 'image');
        paymentMime = paymentImage.type;
      }

      return {
        id: editEvent ? editEvent.id : `evt_${Date.now()}_${Math.random()}`,
        status: editEvent ? editEvent.status : 'pending',
        userId,
        schedule: {
          name: eventName.trim() || undefined,
          date: eventDate,
          time: eventTime,
          timestamp: scheduledTimestamp,
          repeat,
          repeatConfig: repeat !== 'none' ? {
            type: repeatInfinite ? 'infinite' : 'count',
            count: repeatInfinite ? undefined : repeatCount,
            total: repeatInfinite ? undefined : repeatCount
          } : undefined,
          isPaused: editEvent ? editEvent.schedule.isPaused : false
        },
        content: {
          text: texts.find(t => t.text.trim())?.text.trim() || undefined,
          texts: texts.filter(t => t.text.trim()).map(t => t.text.trim()),
          images: uploadedImages,
          videos: uploadedVideos,
          audios: uploadedAudios,
          documents: uploadedDocuments,
          paymentFormat: paymentEnabled ? {
            enabled: true,
            media: uploadedPaymentUrl ? {
              type: paymentMime.includes('gif') ? 'gif' : 'image',
              url: uploadedPaymentUrl,
              mime: paymentMime
            } : undefined,
            data: paymentData
          } : undefined,
          interactive: (paymentEnabled && paymentData.mode === 'url') ? {
            type: 'cta_url',
            body: { text: "Haz clic para pagar" },
            action: {
              name: 'cta_url',
              parameters: {
                display_text: (paymentData.linkType === 'yape' ? 'Pagar con Yape' : paymentData.linkType === 'plin' ? 'Pagar con Plin' : `Pagar en ${paymentData.bank.trim()}`).substring(0, 20),
                url: paymentData.url.trim()
              }
            }
          } : undefined
        },
        createdAt: Date.now()
      };
    } finally {
      setIsUploading(false);
    }
  };

"""
content = content[:handle_send_start] + imperative_code + content[handle_send_start:]


# 3. Clean up the handleSend inside EventChapterForm to use processEventData (though it might not be used directly anymore, it's good for single mode)
handle_send_replace = """  const handleSend = async () => {
    try {
      const event = await processEventData();
      onSend(event);
      onClose();
    } catch (err: any) {
      alert(err.message || "Error al subir archivos. Revisa tu conexión.");
    }
  };"""

# We replace the original handleSend block:
start_idx = content.find('const handleSend = async () => {', handle_send_start + len(imperative_code))
end_idx = content.find('return (', start_idx)
content = content[:start_idx] + handle_send_replace + "\n\n  " + content[end_idx:]


# 4. Remove the wrapper background from EventChapterForm so it fits inside the new Wrapper
# We will replace `<div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[99999] flex items-center justify-center p-4">`
wrapper_start = content.find('<div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[99999] flex items-center justify-center p-4">')
wrapper_inner_start = content.find('<div className="bg-[#171717]', wrapper_start)
wrapper_end = content.find('  );', wrapper_inner_start) # Find the end of return

# Actually, to make it simple we can just keep EventChapterForm's UI exactly the same, but the wrapper just hides the main Header/Footer if it's in a tab.
# Let's just modify the return statement of EventChapterForm to only return the "Content" part.
# The content part starts at: `{/* Content */}`
content_start = content.find('{/* Content */}', wrapper_inner_start)
content_end = content.find('{/* Footer */}', content_start)

# We will change EventChapterForm to just return the form content
event_ch_form_return_replace = content[content_start:content_end]
# Remove `flex-1 overflow-y-auto` from the content div to make it fit inside
event_ch_form_return_replace = event_ch_form_return_replace.replace('<div className="flex-1 overflow-y-auto p-4 space-y-4">', '<div className="p-4 space-y-4">')

return_block_start = content.find('return (', start_idx)
return_block_end = content.find('};', return_block_start)

# Also need to keep the EmojiPickers and AudioRecorder modals outside.
# Let's extract the modals from the bottom of EventChapterForm.
modals_start = content.find('{/* Audio Recorder */}', content_end)
modals_end = content.find('</>', modals_start)
if modals_start == -1: modals_start = return_block_end


new_return = (
  "\n  return (\n    <>\n      "
  + event_ch_form_return_replace
  + "\n      "
  + content[modals_start:modals_end]
  + "\n    </>\n  );\n});\n"
)

content = content[:return_block_start] + new_return + content[return_block_end + 2:]

# Now append the New Wrapper component `EventCreator`
wrapper_code = """
export const EventCreator: React.FC<EventCreatorProps> = (props) => {
  const [mode, setMode] = useState<'single' | 'vary'>('single');
  const [chapters, setChapters] = useState([{ id: `chapter_${Date.now()}`, name: 'Capítulo 1', initialData: props.initialData }]);
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  
  const chapterRefs = useRef<any[]>([]);

  // Añadir un nuevo capítulo
  const handleAddChapter = () => {
    // Calculamos la hora por defecto para el nuevo cap: hora del cap anterior + 1 min
    // Pero como los datos viajan al ref, lo más fácil es usar current time + chapters.length min
    const now = new Date();
    now.setMinutes(now.getMinutes() + chapters.length + 1);
    
    setChapters([
      ...chapters, 
      { 
        id: `chapter_${Date.now()}_${chapters.length}`, 
        name: `Capítulo ${chapters.length + 1}`,
        initialData: { 
          date: now.toISOString().split('T')[0], 
          time: now.toTimeString().split(' ')[0].slice(0, 5) 
        }
      }
    ]);
    setActiveChapterIndex(chapters.length);
    setMode('vary');
  };

  const handleSendAll = async () => {
    setIsSaving(true);
    try {
      if (mode === 'single') {
        const eventData = await chapterRefs.current[0].getEventData();
        props.onSend(eventData);
      } else {
        const eventsData = await Promise.all(
          chapters.map((_, i) => chapterRefs.current[i].getEventData())
        );
        
        // Validation for increasing time could be checked here
        for (let i = 1; i < eventsData.length; i++) {
          if (eventsData[i].schedule.timestamp <= eventsData[i-1].schedule.timestamp) {
            alert(`El ${chapters[i].name} debe programarse a una hora posterior al ${chapters[i-1].name}.`);
            setIsSaving(false);
            return;
          }
        }

        // Send all
        eventsData.forEach(ev => props.onSend(ev));
      }
      props.onClose();
    } catch (err: any) {
      alert(err.message || 'Error al guardar los eventos');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[99999] flex items-center justify-center p-4">
      <div className="bg-[#171717] rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col border border-[#1a1a1a]">
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[#1a1a1a] shrink-0">
          <div className="flex items-center gap-3">
            <Calendar className="w-5 h-5 text-red-400" />
            <h2 className="text-white font-semibold text-lg">
              {props.editEvent ? 'Editar Detalles del Evento' : (mode === 'vary' ? 'Crear Múltiples Eventos (Variar)' : 'Crear Evento Programado')}
            </h2>
          </div>
          <button
            onClick={props.onClose}
            className="p-2 rounded-lg hover:bg-[#0d0f0f] transition-colors"
          >
            <X className="w-5 h-5 text-white/70" />
          </button>
        </div>

        {/* Tabs Bar for Chapters (Only show if multiple or not editing) */}
        {!props.editEvent && (
          <div className="flex items-center gap-2 px-4 py-3 border-b border-[#1a1a1a] overflow-x-auto shrink-0 bg-[#0d0f0f]">
            <div className="flex bg-[#1a1a1a] rounded p-1 mr-2 shrink-0">
               <button 
                 onClick={() => setMode('single')}
                 className={`px-3 py-1.5 rounded text-xs font-bold uppercase transition-colors ${mode === 'single' ? 'bg-[#00a884] text-white' : 'text-white/50 hover:text-white'}`}
               >
                 Repetir
               </button>
               <button 
                 onClick={() => { setMode('vary'); if(chapters.length === 1) handleAddChapter(); }}
                 className={`px-3 py-1.5 rounded text-xs font-bold uppercase transition-colors ${mode === 'vary' ? 'bg-[#00a884] text-white' : 'text-white/50 hover:text-white'}`}
               >
                 Variar Capítulo
               </button>
            </div>

            {mode === 'vary' && chapters.map((cap, i) => (
              <button
                key={cap.id}
                onClick={() => setActiveChapterIndex(i)}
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
                onClick={handleAddChapter}
                className="shrink-0 p-1.5 rounded-full bg-white/5 hover:bg-white/10 transition-colors ml-1"
                title="Añadir Capítulo"
              >
                <Plus className="w-4 h-4 text-[#00a884]" />
              </button>
            )}
          </div>
        )}

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto custom-scrollbar relative">
           {chapters.map((cap, i) => (
             <div key={cap.id} style={{ display: activeChapterIndex === i ? 'block' : 'none' }}>
               <EventChapterForm 
                 ref={(el) => chapterRefs.current[i] = el}
                 onClose={props.onClose}
                 onSend={props.onSend}
                 userId={props.userId}
                 initialData={cap.initialData}
                 editEvent={props.editEvent}
                 onValidationUpdate={() => {}}
               />
             </div>
           ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-4 border-t border-[#1a1a1a] shrink-0 bg-[#0d0f0f]">
          <button
            onClick={props.onClose}
            className="px-4 py-2 text-white/70 hover:text-white transition-colors text-sm font-medium"
          >
            Cancelar
          </button>
          <button
            onClick={handleSendAll}
            disabled={isSaving}
            className={`px-6 py-2 rounded-lg font-medium flex items-center justify-center gap-2 transition-all ${
              isSaving 
                ? 'bg-[#1e2e26] cursor-not-allowed text-[#00a884]/50' 
                : 'bg-[#00a884] text-white hover:bg-[#00d699]'
            }`}
          >
            {isSaving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                {mode === 'vary' ? `Programar ${chapters.length} Eventos` : 'Programar Evento'}
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
};
"""

content += wrapper_code

with open('c:/Users/Marihuana/Downloads/BOT CRM/components/EventCreator.tsx', 'w', encoding='utf-8') as f:
    f.write(content)

print("EventCreator successfully refactored.")
