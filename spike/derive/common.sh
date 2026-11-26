# shared paths for spike derive scripts (throwaway)
SPIKE=/Users/nguyenvanmanh/AI-Workspace/src/OnADate/spike
FFMPEG=$SPIKE/ffmpeg/out/bin/ffmpeg
FFPROBE=$SPIKE/ffmpeg/out/bin/ffprobe
CLIPS=/Users/nguyenvanmanh/BETO-media/real-clips
# elapsed seconds of a command (python wall clock, 3 decimals)
timed() { python3 -I -c 'import subprocess,sys,time;t=time.time();r=subprocess.run(sys.argv[1:],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);print("%.3f"%(time.time()-t));sys.exit(r.returncode)' "$@"; }
