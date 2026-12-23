# Writes the .DS_Store of the macOS disk image: a plain icon window with BeatVote on the left and the
# Applications link on the right, so the user drags one onto the other. Same keys as dmgbuild, which
# only runs on macOS. No background picture: that needs an alias record of the mounted volume.
import sys

from ds_store import DSStore

WIDTH, HEIGHT = 540, 360

with DSStore.open(sys.argv[1], 'w+') as d:
    d['.']['vSrn'] = ('long', 1)
    d['.']['bwsp'] = {
        'WindowBounds': f'{{{{200, 120}}, {{{WIDTH}, {HEIGHT}}}}}',
        'ShowStatusBar': False,
        'ShowToolbar': False,
        'ShowTabView': False,
        'ShowPathbar': False,
        'ShowSidebar': False,
        'ContainerShowSidebar': False,
        'PreviewPaneVisibility': False,
        'SidebarWidth': 0,
    }
    d['.']['icvp'] = {
        'viewOptionsVersion': 1,
        'backgroundType': 0,
        'backgroundColorRed': 1.0,
        'backgroundColorGreen': 1.0,
        'backgroundColorBlue': 1.0,
        'gridOffsetX': 0.0,
        'gridOffsetY': 0.0,
        'gridSpacing': 100.0,
        'arrangeBy': 'none',
        'showIconPreview': True,
        'showItemInfo': False,
        'labelOnBottom': True,
        'textSize': 13.0,
        'iconSize': 128.0,
        'scrollPositionX': 0.0,
        'scrollPositionY': 0.0,
    }
    d['.']['icvl'] = (b'type', b'icnv')
    d['BeatVote.app']['Iloc'] = (140, 160)
    d['Applications']['Iloc'] = (400, 160)
