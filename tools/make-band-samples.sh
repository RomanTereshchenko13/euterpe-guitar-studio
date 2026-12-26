#!/bin/bash
# Rebuild the band's samples (src/samples/bd-*.mp3, bs-*.mp3) from their CC0 sources.
# usage: tools/make-band-samples.sh <VCSL checkout> <karoryfer.growlybass checkout> [out dir, default src/samples]
#   VCSL:       https://github.com/sgossner/VCSL
#   Growlybass: https://github.com/sfzinstruments/karoryfer.growlybass
set -e
V=$1; G=$2; OUT=${3:-src/samples}; mkdir -p "$OUT"
M="$V/Membranophones/Struck Membranophones"; I="$V/Idiophones/Struck Idiophones"
B="$G/sustain"
TMP=$(mktemp -d)
# peak NAME SOURCE LENGTH_S FADE_S [KBPS]: trim the lead-in, cut, fade, peak -3 dBFS, mono MP3
peak(){ ffmpeg -loglevel error -y -i "$2" -af "silenceremove=start_periods=1:start_threshold=-50dB,atrim=0:$3,afade=t=out:st=$(python3 -c "print(max(0,$3-$4))"):d=$4" -ac 1 -ar 44100 -f wav $TMP/tmp.wav
  g=$(ffmpeg -i $TMP/tmp.wav -af volumedetect -f null - 2>&1 | grep max_volume | awk '{print $5}')
  ffmpeg -loglevel error -y -i $TMP/tmp.wav -af "volume=$(python3 -c "print(-3-($g))")dB" -ac 1 -ar 44100 -b:a ${5:-64}k "$OUT/$1.mp3"; }
peak bd-kick-1  "$M/Bass Drum 1/BDrumNew_hit_v3_rr1_Sum.wav" 0.45 0.2
peak bd-kick-2  "$M/Bass Drum 1/BDrumNew_hit_v5_rr1_Sum.wav" 0.45 0.2
peak bd-kick-3  "$M/Bass Drum 1/BDrumNew_hit_v5_rr2_Sum.wav" 0.45 0.2
peak bd-kick-4  "$M/Bass Drum 1/BDrumNew_hit_v7_rr1_Sum.wav" 0.45 0.2
peak bd-snare-1 "$M/Snare Drum, Modern 1/Snare2_HitSN_v3_rr1_Mid.wav" 0.4 0.15
peak bd-snare-2 "$M/Snare Drum, Modern 1/Snare2_HitSN_v5_rr1_Mid.wav" 0.45 0.15
peak bd-snare-3 "$M/Snare Drum, Modern 1/Snare2_HitSN_v5_rr2_Mid.wav" 0.45 0.15
peak bd-snare-4 "$M/Snare Drum, Modern 1/Snare2_HitSN_v7_rr1_Mid.wav" 0.5 0.15
peak bd-snare-5 "$M/Snare Drum, Modern 1/Snare2_HitSN_v7_rr2_Mid.wav" 0.5 0.15
peak bd-hat-1   "$I/Hi-Hat Cymbal/HiHat_HitC_v2_rr1_Mid.wav" 0.25 0.1
peak bd-hat-2   "$I/Hi-Hat Cymbal/HiHat_HitC_v2_rr2_Mid.wav" 0.25 0.1
peak bd-hat-3   "$I/Hi-Hat Cymbal/HiHat_HitC_v3_rr1_Mid.wav" 0.25 0.1
peak bd-hat-4   "$I/Hi-Hat Cymbal/HiHat_HitC_v3_rr2_Mid.wav" 0.25 0.1
peak bd-hat-5   "$I/Hi-Hat Cymbal/HiHat_HitC_v4_rr1_Mid.wav" 0.25 0.1
peak bd-ohat-1  "$I/Hi-Hat Cymbal/HiHat_HitO_rr1_Mid.wav" 0.9 0.4
peak bd-crash-1 "$I/Suspended Cymbal 1/susCymb1_hit_stick_f1.wav" 2.4 1.2
peak bd-tom-0   "$M/Tom 1/Stick/TomH_HitS_v3_rr1_Mid.wav" 0.6 0.25
peak bd-tom-2   "$M/Tom 2/Stick/TomL_HitS_v3_rr1_Mid.wav" 0.7 0.25
for n in e2:28 gb2:30 a2:33 c3:36 eb3:39 gb3:42 a3:45 c4:48 eb4:51 gb4:54 a4:57; do f=${n%%:*}; m=${n##*:};
  peak bs-$m-1 "$B/${f}_f_rr1.wav" 1.6 0.5 56
  peak bs-$m-2 "$B/${f}_f_rr2.wav" 1.6 0.5 56
done
rm -rf "$TMP"
