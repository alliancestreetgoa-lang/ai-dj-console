// Famous songs for each DJ type: public YouTube playlists.
// Every playlist here was opened in a real YouTube player on 5 Dec 2026 (the last 56, for the seven newer DJ types
// and the Goa parties, later that day) and its songs were read back,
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
    ['PLK4YVULuuXoAJH4lnzFta-C9ukTWdOUWK', 'Melodic house classics', 'classic'], // 116
    ['PLbW1HXQGqrACeiG2p4e-x0sAfGGhZNFa7', 'Deep house (Defected style)', 'classic'], // 194
    ['PLaq_6rg1_jQVq07KqXc-89KKKLhfFl_tZ', 'Tropical house summer hits', 'classic'], // 100
    ['PLNjVKDn-Jmf5R1DsTLghgLAokzgURRwGA', 'House anthems of 2026', 'trending'], // 140
    ['PL_mgZN7oTU8QwMmdp_wo49OgtainJj3lM', 'Organic house 2026', 'trending'], // 57
  ],
  techno: [
    ['PL6h23obmMCo_n-Npf3QB88IOVw4upGPyO', 'Techno classics', 'classic'], // 60
    ['PLfUrt4SWeGgJXINJLTXpr7Db9LDV-EEbQ', 'Best techno of the 90s and 2000s', 'classic'], // 200
    ['PLAA44ECEFAF78C038', '90s techno and rave classics', 'classic'], // 200
    ['PLw3qYzE0rBFI5bz8auFYEnNqmIO2pQuXD', 'Peak-time techno 2010 to 2019', 'classic'], // 114
    ['PL-_HauNKjNPtf4fxLLIvJFSkWwFu5GkXy', 'Minimal techno classics', 'classic'], // 40
    ['PLUhmFMjOHcoP7j6o7uuyf24kJzSG6iI-W', 'Melodic house and techno top 100', 'classic'], // 115
    ['PLtL9tpZykqZ9xu6uuay1Fvlk0zKBnVbwo', 'Peak-time techno 2026', 'trending'], // 61
    ['PLMmqTuUsDkRIRLhvv__M5xoYBOlO4Am36', 'Minimal techno 2026', 'trending'], // 100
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
    ['PLN34QNwcWHHlVmQii9dWNa3UaJJuMRN5Y', 'Progressive house anthems', 'classic'], // 92
    ['PLeuzMKKT05UArjCFfXqYYt0Zbxl1kXqjU', 'Tomorrowland mainstage 2026', 'trending'], // 83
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
    ['PLYmK3JHhP4fdCl2NVP30MFIAQMFXVeBCG', 'Bollywood wedding songs', 'classic'], // 112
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
  trance: [
    ['PLRbcUrcJVEmX_eaAsubNOWfE4SlhGqjW4', 'Trance top 1000 (Armada)', 'classic'], // 200
    ['RDCLAK5uy_m5-Ur8LO4mxLbawH6xdL4htYBw9mq-1RI', 'Trance classics', 'classic', 'unlisted'], // 55, YouTube Music's own "Trance Classics"
    ['PLDKkQBH8I6JCUJ9fBROUyG6adIQ0rnaer', 'Anjunabeats classics top 50', 'classic'], // 48
    ['PLpUOj4Y8Z5FldKY-4qGUW6NASlXCs9WKk', 'Vocal trance classics', 'classic'], // 200
    ['PLDKkQBH8I6JC29YwyQk_qODOA11tF5J6Q', 'Trance and progressive 2026', 'trending'], // 52
    ['RDCLAK5uy_n-yE4nMyeF6YgTQscr--yzCqcyxZeZlJ4', 'New trance hits 2026', 'trending', 'unlisted'], // 170, YouTube Music's own "Trance & Progressive 2026"
  ],
  psytrance: [
    ['PL_VrQ0UfwvG7d77D_DYZ6p1JZ9xlnHa9z', 'Psytrance essentials', 'classic'], // 105
    ['PLQeE3PfbxuX8_y4ddGqP4EqjZdTvzJL52', 'Goa trance classics', 'classic'], // 139
    ['PL4573FD0E2001883F', 'Full-on psytrance 2000 to 2006', 'classic'], // 158
    ['PLeVcEG6-olxsj7qhuATt4nAgGzy7NEZs9', 'Night full-on psytrance', 'classic'], // 200
    ['PLZyOmrqDB4epfCSPdQkyMb5P-7-GSUC82', 'Dark psy', 'classic'], // 69
    ['PLqaY2OA21SnokQdJxbrCeMoh7yFIC7K6J', 'Hi-tech psytrance (170 to 200 BPM)', 'classic'], // 32
    ['PL2pGxd3fWD4FrILBCkwTA5I89Fs-doXNg', 'Hi-tech and psycore (200 to 300 BPM)', 'classic'], // 140
    ['PLMmqTuUsDkRJpWfytpMZqz-CqAhGBApx1', 'Top 100 psytrance of 2026', 'trending'], // 100, starts with joke tracks
  ],
  dubstep: [
    ['PLhPQ84OHD1fsFAtymQ8Pt3OJS2_dbbEjo', 'Dubstep classics', 'classic'], // 200
    ['PL71B8152559FA2805', 'UKF dubstep 2009 to 2010', 'classic'], // 133
    ['PLA48B3068BF5AF344', 'UKF dubstep 2012', 'classic'], // 110
    ['PLeWle4GdGS-sdNaLrM7f8sKyXDf98jkci', 'Never Say Die releases', 'classic'], // 200
    ['PLJtpjlkBVF4yJVPNl6mYT30IcvFtoWDu3', 'Top 100 dubstep of 2026', 'trending'], // 100
    ['PL_GIjsCumTTnKkmnYeFUbmZwxDnoYWkig', 'UKF dubstep 2026', 'trending'], // 136
  ],
  hardstyle: [
    ['PLSjIFNZj7l1JULAkCiO2qkMZWi4aFghZS', 'Best hardstyle songs of all time', 'classic'], // 104
    ['PLTDGizBBbYIUHPjHjnFc6RaaJnO-eF6H7', 'Defqon.1 anthems', 'classic'], // 35
    ['PLQjtO2fjgHKUovI5ioi8MTgmE-3lfKXqm', 'Q-dance hardstyle top 100 (2018)', 'classic'], // 99
    ['PLm90DCMQmtllQtGOUBbSIF7UJmZbtBWRW', 'Euphoric hardstyle 2010 to 2023', 'classic'], // 171
    ['PLm90DCMQmtlm9PukV_1YXzkzwg8-cqkbs', 'Hardstyle 2026 picks', 'trending'], // 54
    ['PLYOl-YUABCj-dvg44MPGRTP1-7YgevBDK', 'Best of hardstyle 2026', 'trending'], // 200
  ],
  lounge: [
    ['PLpH6WIxi6ZTvsJ-VamH0d1Fu4FZ3QBUcI', 'Chill-out: Air, Bonobo, Thievery Corporation', 'classic'], // 153
    ['PL1HMxetQwagnAHJjja5mqfQFmK4AzgSU1', 'Cafe del Mar classics', 'classic'], // 31
    ['PLUq94j82_ICojHc0Yqo2_QRrO7KSj95fo', 'Best of Buddha-Bar', 'classic'], // 39
    ['PLSVlxqTPg2ha88DMvVjCtkekR80v5ReDe', 'Hotel Costes lounge', 'classic'], // 53
    ['PLKGxNzlrEXxIkBjKEaHLTu1W9eQq8vDzb', 'Classic chill-out album hits', 'classic'], // 77
    ['PLSr_oFUba1jt_MujQWVcOzP0n2RNwi1aO', 'Chill house (Selected.)', 'classic'], // 151
    ['PLSr_oFUba1jvgGaKhqcnEajazLQy-qydV', 'Chill deep house 2026 (Selected.)', 'trending'], // 170
    ['PLqP7At6_Cf_alSnvNgtUskQtSU0uVzskj', 'Chill house 2026 (ChillYourMind)', 'trending'], // 200
  ],
  retro: [
    ['PLGBuKfnErZlAGTaM4VCcpOPCUjpQu0HmW', '70s disco hits', 'classic'], // 60
    ['PLmXxqSJJq-yXrCPGIT2gn8b34JjOrl4Xf', '80s hits (Rhino)', 'classic'], // 186
    ['PL9tY0BWXOZFtCYYiFndg8iCepdEStORoa', '90s pop party (Vevo)', 'classic'], // 129
    ['PL39z-AAkkats9VE4V8gdQyIjqp21nao9p', '2000s party hits', 'classic'], // 80
    ['PLkqz3S84Tw-S9vEjDjX0qDy2BzbkAZYy_', '80s party (Vevo)', 'classic'], // 33
    ['RDCLAK5uy_lwXnxGJ28lRP8WzewNcEpQKoSkysytWfU', 'Disco classics', 'classic', 'unlisted'], // 79, YouTube Music's own "Classic Disco Hits"
  ],
  open: [
    ['PLEZwKffWdXu2I_6LT4W0nET2-k6FusriK', 'Open format: English, Hindi, Punjabi', 'classic'], // 196
    ['PLxFtPSgwfSZ-rB95t53xHWWV46jFlZP6-', 'Open format party (international)', 'classic'], // 200
    ['PL10BZg10BCDQxKXg0qN_-Y6RwvfdDvJdy', 'Top 100 party songs of all time', 'classic'], // 91
    ['PLMS6cAgMpeKFytXf6nVUiEvE6XY295xcx', 'EDM-pop, Punjabi and Hindi party', 'classic'], // 200
    ['PLm90DCMQmtlk-56uVEQ7spHGjBICRX87D', 'Wedding reception favourites', 'classic'], // 194
    ['PL-QvSRz8uhNF-l-oeezLtml1bEmXBd9fa', 'Party dance hits 2026', 'trending'], // 70, starts with joke tracks
  ],
};
