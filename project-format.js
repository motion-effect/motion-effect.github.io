/* Motion Effect portable project bridge v1.1. */
(function (global) {
  'use strict';
  const FORMAT = 'motion-effect-project', VERSION = 1;
  const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  function parseResolution(value) {
    const m = String(value || '1080x1920').match(/^(\d{2,5})\s*x\s*(\d{2,5})$/i);
    return m ? { width: Number(m[1]), height: Number(m[2]) } : { width: 1080, height: 1920 };
  }
  function toPortableProject(legacy) {
    if (!legacy || legacy.id == null || !legacy.name) throw new Error('Invalid legacy project.');
    const size = parseResolution(legacy.resolution);
    const clips = legacy.editor && Array.isArray(legacy.editor.clips) ? legacy.editor.clips : [];
    const groups = new Map();
    clips.forEach((c, index) => {
      const raw = String(c.type || 'video').toLowerCase();
      const type = ({video:'VIDEO',image:'IMAGE',audio:'AUDIO',text:'TEXT',overlay:'OVERLAY'})[raw] || 'VIDEO';
      if (!groups.has(type)) groups.set(type, []);
      groups.get(type).push({
        id: String(c.id || ('clip-' + index)),
        sourceUri: c.assetId == null ? null : String(c.assetId),
        displayName: String(c.name || 'Untitled media'),
        startMs: Math.max(0, Math.round(number(c.start) * 1000)),
        sourceStartMs: Math.max(0, Math.round(number(c.sourceStart) * 1000)),
        durationMs: Math.max(1, Math.round(number(c.duration, 1) * 1000)),
        speed: Math.max(0.01, number(c.speed, 1)),
        transform: {
          x:number(c.x), y:number(c.y), scaleX:number(c.scaleX, 1), scaleY:number(c.scaleY, 1),
          rotation:number(c.rotation), opacity:number(c.opacity, 1)
        },
        keyframes: Array.isArray(c.keyframes) ? c.keyframes : []
      });
    });
    return {
      format: FORMAT, version: VERSION,
      project: {
        id:String(legacy.id), name:String(legacy.name), width:size.width, height:size.height,
        frameRate:number(legacy.fps, 30),
        durationMs:Math.max(0, ...clips.map(c => (number(c.start) + number(c.duration)) * 1000)),
        createdAtMs:legacy.createdAt ? (Date.parse(legacy.createdAt) || 0) : 0,
        updatedAtMs:Date.now(),
        legacy:{ type:legacy.type||null, ratio:legacy.ratio||null, resolution:legacy.resolution||null, fps:legacy.fps||null, description:legacy.description||'', date:legacy.date||'' },
        tracks:Array.from(groups, ([type, items], index) => ({
          id:'legacy-track-'+type.toLowerCase(), name:type+' '+(index+1), type,
          isMuted:false, isVisible:true, isLocked:false, clips:items
        }))
      },
      // Keeps the web editor's complete native data for lossless web-to-web round trips.
      legacyProject: legacy
    };
  }
  function validatePortableProject(value) {
    if (!value || value.format !== FORMAT || value.version !== VERSION || !value.project || !Array.isArray(value.project.tracks)) throw new Error('Unsupported or invalid Motion Effect project file.');
    if (!value.project.id || !value.project.name) throw new Error('Project metadata is incomplete.');
    return value;
  }
  function toLegacyProject(value) {
    validatePortableProject(value);
    if (value.legacyProject && value.legacyProject.editor) return JSON.parse(JSON.stringify(value.legacyProject));
    const p = value.project;
    const clips = [];
    for (const track of p.tracks) for (const c of (track.clips || [])) {
      clips.push({
        id:String(c.id), type:String(track.type || 'VIDEO').toLowerCase(),
        name:String(c.displayName || 'Imported clip'), assetId:c.sourceUri || null,
        start:number(c.startMs)/1000, sourceStart:number(c.sourceStartMs)/1000,
        duration:Math.max(0.001, number(c.durationMs, 1000)/1000),
        speed:number(c.speed, 1), x:number(c.transform && c.transform.x),
        y:number(c.transform && c.transform.y), scaleX:number(c.transform && c.transform.scaleX, 1),
        scaleY:number(c.transform && c.transform.scaleY, 1), rotation:number(c.transform && c.transform.rotation),
        opacity:number(c.transform && c.transform.opacity, 1)
      });
    }
    return {
      id:String(p.id), name:String(p.name), resolution:p.width+'x'+p.height, fps:number(p.frameRate,30),
      type:'Imported project', date:new Date().toLocaleDateString('id-ID'),
      editor:{version:1, clips}
    };
  }
  global.MotionEffectProjectBridge = Object.freeze({ format:FORMAT, version:VERSION, toPortableProject, toLegacyProject, validatePortableProject });
})(window);
