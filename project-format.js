/* Motion Effect portable project bridge v1. Legacy localStorage adapter. */
(function (global) {
  'use strict';
  const FORMAT = 'motion-effect-project', VERSION = 1;
  function parseResolution(value) {
    const m = String(value || '1080x1920').match(/^(\d{2,5})\s*x\s*(\d{2,5})$/i);
    return m ? { width: Number(m[1]), height: Number(m[2]) } : { width: 1080, height: 1920 };
  }
  function toPortableProject(legacy) {
    if (!legacy || !legacy.id || !legacy.name) throw new Error('Invalid legacy project.');
    const size = parseResolution(legacy.resolution);
    const clips = legacy.editor && Array.isArray(legacy.editor.clips) ? legacy.editor.clips : [];
    const groups = new Map();
    clips.forEach(c => {
      const raw = String(c.type || 'video').toUpperCase();
      const type = ['VIDEO','IMAGE','AUDIO','TEXT','OVERLAY'].includes(raw) ? raw : 'VIDEO';
      if (!groups.has(type)) groups.set(type, []);
      groups.get(type).push({
        id: String(c.id || ''), sourceUri: c.assetId ? String(c.assetId) : null,
        displayName: String(c.name || 'Untitled media'),
        startMs: Math.max(0, Math.round(Number(c.start || 0) * 1000)),
        sourceStartMs: Math.max(0, Math.round(Number(c.trimStart || 0) * 1000)),
        durationMs: Math.max(1, Math.round(Number(c.duration || 1) * 1000)),
        speed: Number(c.speed || 1),
        transform: { x:Number(c.x||0), y:Number(c.y||0), scaleX:Number(c.scaleX||1), scaleY:Number(c.scaleY||1), rotation:Number(c.rotation||0), opacity:Number(c.opacity == null ? 1 : c.opacity) },
        keyframes: Array.isArray(c.keyframes) ? c.keyframes : []
      });
    });
    return {
      format: FORMAT, version: VERSION,
      project: {
        id:String(legacy.id), name:String(legacy.name), width:size.width, height:size.height,
        frameRate:Number(legacy.fps || 30),
        durationMs:Math.max(0, ...clips.map(c => (Number(c.start||0)+Number(c.duration||0))*1000)),
        createdAtMs:legacy.createdAt ? (Date.parse(legacy.createdAt)||0) : 0,
        updatedAtMs:Date.now(),
        legacy:{ type:legacy.type||null, ratio:legacy.ratio||null, resolution:legacy.resolution||null, fps:legacy.fps||null, description:legacy.description||'', date:legacy.date||'' },
        tracks:Array.from(groups, ([type, items], index) => ({
          id:'legacy-track-'+type.toLowerCase(), name:type+' '+(index+1), type,
          isMuted:false, isVisible:true, isLocked:false, clips:items
        }))
      }
    };
  }
  function validatePortableProject(value) {
    if (!value || value.format !== FORMAT || value.version !== VERSION || !value.project || !Array.isArray(value.project.tracks)) throw new Error('Unsupported or invalid Motion Effect project file.');
    if (!value.project.id || !value.project.name) throw new Error('Project metadata is incomplete.');
    return value;
  }
  global.MotionEffectProjectBridge = Object.freeze({ format:FORMAT, version:VERSION, toPortableProject, validatePortableProject });
})(window);
