// Famous songs for each DJ type: public YouTube playlists.
// Every playlist here was opened in a real YouTube player on 5 Dec 2026 and its songs were read back,
// so the name matches what is inside and none of them is empty. The number after each line is the
// number of songs the player could see that day (the player shows at most 200).
// The app plays them through YouTube's own player. Nothing is downloaded.
// Each entry: [playlist id, short name shown in the app, kind]. kind: 'classic' = always-played songs, 'trending' = current hits.
// A fourth word 'unlisted' marks a playlist made by YouTube Music itself: it plays, but its name cannot be looked up, so it is not checked.
// The first playlist of a DJ type is the one that plays unless another is chosen.
// The playlists belong to other people and can change or disappear; the app leaves out any that no longer exist,
// and the app moves to the next one if a playlist turns out to be empty.
export const FAMOUS = {
  house: [
    ['PL7F8bxFSznDP4CkVdtJmgGaAVMb1K56I6', 'House anthems', 'classic'], // 56
    ['PLxJHpGANcEdlvj5Vzt31cwDZmUobEKzn7', '90s house classics', 'classic'], // 58
    ['PLm90DCMQmtlnO3l7YL0e7VbcP4LXpdxzd', 'Modern house hits', 'classic'], // 77
    ['PLw3qYzE0rBFL5n672jvBSFloWC8cT4F6i', 'House 2020 to 2024', 'classic'], // 200
    ['PLN7cMrOW13bcGIvUm9rHOHfyGMueAo4eW', 'Tech house', 'classic'], // 76
    ['PLNjVKDn-Jmf5R1DsTLghgLAokzgURRwGA', 'House anthems of 2026', 'trending'], // 140
  ],
  techno: [
    ['PL6h23obmMCo_n-Npf3QB88IOVw4upGPyO', 'Techno classics', 'classic'], // 60
    ['PLfUrt4SWeGgJXINJLTXpr7Db9LDV-EEbQ', 'Best techno of the 90s and 2000s', 'classic'], // 200
    ['PLAA44ECEFAF78C038', '90s techno and rave classics', 'classic'], // 200
    ['PLw3qYzE0rBFI5bz8auFYEnNqmIO2pQuXD', 'Peak-time techno 2010 to 2019', 'classic'], // 114
    ['PLtL9tpZykqZ9xu6uuay1Fvlk0zKBnVbwo', 'Peak-time techno 2026', 'trending'], // 61
  ],
  hiphop: [
    ['PLxFycXVYYhX7xHUZIWnP5a2yCIlfhtVXU', 'Hip-hop party anthems', 'classic'], // 200
    ['PLjF50Dlp9iekqoH6x-DVqzaoNfxSF_pCZ', '90s and 2000s hip-hop and R&B hits', 'classic'], // 188
    ['PL4xqRMQ2GXalF74aoEoGtf19nIPgzLk8U', 'Top 100 hip-hop songs of the 90s', 'classic'], // 100
    ['PLJygS-sIE3yYLXTuoX3mJnyGhYvZ7nsMo', 'Legendary 2000s hip-hop', 'classic'], // 123
    ['PLWUV592C1De6pbZoF8GTzSeqEu18wSQCs', 'Club bangers: hip-hop and R&B', 'classic'], // 200
    ['PLaaN2AkhvhFuzjh6cWItkNUoPlITtaQd-', 'Rap hits 2026', 'trending'], // 100
  ],
  festival: [
    ['PLVSP4YHCkwk5QeMmLfYwZLSynPjG6vqRU', 'EDM festival classics', 'classic'], // 148
    ['PLw-VjHDlEOgs658kAHR_LAaILBXb-s6Q5', 'Best EDM songs of all time', 'classic'], // 130
    ['PLGSM_9xGR1O_5RqdNwzSijOHx63Fws9qt', 'Festival year 2013', 'classic'], // 95
    ['PLr0aPBAziQ6D3omzUBmYnaTKP16BJ9F74', 'Festival year 2012', 'classic'], // 31
    ['PLUHdivV5QCGcdDUYkS1m5V0T4cUsE5elv', 'Big room mainstage', 'classic'], // 200
  ],
  dnb: [
    ['PLKsiRyayPqRIKWQHqo6FWMReO8CALopoa', 'Best drum & bass songs', 'classic'], // 100
    ['PLbst5BWdSSRRYQukTiMw5xU81LM-ttjIG', 'Drum & bass classics', 'classic'], // 72
    ['PLaaN2AkhvhFt3ailEU2i7OEy42sQ9lL6_', 'Top 100 drum & bass of 2026', 'trending'], // 99
  ],
  afro: [
    ['PLJYyuMTDI-ie5hdkH6z2BakZac5nf5x8W', 'Afrobeats hits', 'classic'], // 90
    ['PLJxrv_s0V2yNWqfwHoK8jRLCWvhQuESDs', 'Top Afrobeats of all time', 'classic'], // 100
    ['PLXb6vFJthl9KVupohPD2ZBITJoxzmX7r_', 'Afro house hits', 'classic'], // 95
    ['PLD2iMOTdsD-U9-F5laOPoRSKbLY3BcGBq', 'Afro house (Keinemusik style)', 'classic'], // 45
    ['PLMyErbWSI4RDWN41L-3e7P4aKAF3bphkj', 'Amapiano', 'classic'], // 158
    ['PLNR2p9ZwPsGevhQaRdey3uoIxvPdQBlA3', 'Afrobeats hits 2026', 'trending'], // 60
  ],
  bollywood: [
    ['PLrScF02cu43hRpPhAIlE3bHaNwQvW5wWU', 'Bollywood dance party', 'classic'], // 116
    ['PLqZ3rWFEe-iAp10OUlTJ1qRKLulkyXSfn', 'Top 100 Bollywood party songs', 'classic'], // 100
    ['PLFFyMei_d85UUT5MhRjd2S22cd_XBqHu3', 'Punjabi party hits', 'classic'], // 172
    ['PLEK4199_zBwCXmmVk6_7Mmn1zRij82ZeN', 'Punjabi bhangra remixes', 'classic'], // 200
    ['PLO6WOx_nE9UImfNyptJF8jrQms9B3xLb8', '90s Bollywood hits', 'classic'], // 74
    ['PLrPkQ8T-o1DZDD-K29s6I9MvE7TZvdDDM', 'Retro Bollywood disco (16 songs)', 'classic'], // 16
    ['PL9bw4S5ePsEFXg-VBA_DR9zOfdC8cpZ17', 'Wedding and sangeet (9 songs)', 'classic'], // 9
    ['RDCLAK5uy_l_Bj8rMsjkhFMMs-eLrA17_zjr9r6g_Eg', 'Bollywood party hits now', 'trending', 'unlisted'], // 100, YouTube Music's own "Bollywood Party" list
    ['PL4fGSI1pDJn4pTWyM3t61lOyZ6_4jcNOw', 'Top 100 in India now (all languages)', 'trending'], // 98
  ],
  pop: [
    ['PLGBuKfnErZlAWQhXqZvJKaC5t0lDJ6hBn', 'Party hits: the top 200', 'classic'], // 200
    ['PLrG1vIAZL-APqYf-mj1TtYxSZucJ6FOhq', 'Party songs 2000 to 2020', 'classic'], // 138
    ['PLKzwBTsNS39tIixbPW297fEdSawpLyt5b', 'Party songs 2010 to 2025', 'classic'], // 140
    ['PLnB5o2vb6IszsIZ04Kr3o417GvwRxRIS7', '2000s dance hits', 'classic'], // 50
    ['PLGBuKfnErZlCZed3VIG70mQBHPH7tKJ6D', '80s and 90s dance hits', 'classic'], // 100
    ['PL3kXme0WFC_5seDOv7KyDZ2JFpMz4vLjh', '90s Eurodance and club hits', 'classic'], // 121
    ['PLRJt6TvetA3Dji4HK_6QgZdNvUfvXmUvb', 'Most played English songs of all time', 'classic'], // 200
    ['PL4fGSI1pDJn6O1LS0XSdF3RyO0Rq_LDeI', 'Top 100 in the US now', 'trending'], // 100
  ],
};
