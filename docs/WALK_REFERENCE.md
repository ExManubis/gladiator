# Walking reference

From the repository root, run `python3 tools/hero/walk_reference.py /tmp/walk-reference` with the game assets, Node 24, Python with NumPy, Pillow and SciPy, DejaVu Sans and FFmpeg available. Save each revision in its own folder.

Profile.png and Front.png show the same eight phases of one stride. Walking.mp4 repeats the strides on separate clocks at real speed. Start with the film for rhythm, then compare the leading knee, trailing heel, pelvis and opposite wrist at matching phases. Inspect the final clothed character from the player's viewpoint before accepting changes.

The reference is the ACCAD Male2_B3_Walk recording, frames 192–312 inclusive, turned to face forward. The game sample uses body_att, the walk base and a straight 1.65 m/s request at 60 Hz. The sketch follows the pelvis. Lines connect joint centres, including the ankle and ball of the foot. The ground is estimated from the low toe marker for each cycle. The sketch cannot establish sole contact or sliding. Left ankle descent marks the start of the game stride. Revisit the phase alignment if the rig or gait changes.

At e329e8b this example takes about 167 steps/min versus 120 in the recording. Compare more walkers before treating any one cadence as a target. Separate free walking from turning, stopping, carrying a helmet, moving a beam with a partner and walking in armour.

Source adapted from the [Open Motion Data Project](https://accad.osu.edu/research/motion-lab/mocap-system-and-data), ACCAD, The Ohio State University, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). See CREDITS.md for further details.
