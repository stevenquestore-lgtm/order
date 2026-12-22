package com.bloodchaos.ban.blastar;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Typeface;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.SoundPool;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.MotionEvent;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

import com.bloodchaos.ban.blastar.utils.Sound;

public class MainActivity extends Activity {
    static final String LOG_ID = "BLOOD-SPACE";
    private boolean gameCompleted = false;
    private int completedLevel = 0, completedScore = 0, completedEnemies = 0, completedStars = 0;
    static final float EXPECTED_DENSITY = 315.0f;  // original target density of runtime device
    static final float EXPECTED_WIDTH = 720.0f;  // original target width of runtime device
    int TS_NORMAL; // normal text size
    int TS_BIG; // large text size
    float densityscalefactor;
    float sizescalefactor;
    DisplayMetrics dm;
    Screen entryScreen;
    PlayScreen playScreen;
    LevelScreen levelScreen;
    AboutScreen aboutScreen;
    Screen currentScreen;
    FullScreenView mainView;
    Typeface gamefont;
    Typeface levelfont;
    MediaPlayer mediaPlayer;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
        setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
        dm = new DisplayMetrics();
        getWindowManager().getDefaultDisplay().getMetrics(dm);
        TS_NORMAL = Math.max(24, (int) (16 * dm.scaledDensity));
        TS_BIG = Math.max(40, (int) (28 * dm.scaledDensity));
        //gamefont = Typeface.createFromAsset(getAssets(), "fonts/elitedanger.ttf");
        //levelfont = Typeface.createFromAsset(getAssets(), "fonts/sugarpunch.ttf");


        // create screens
        entryScreen = new EntryScreen(this);
        playScreen = new PlayScreen(this);
        aboutScreen = new AboutScreen(this);
        levelScreen = new LevelScreen(playScreen, this);

        mainView = new FullScreenView(this);
        setContentView(mainView);

        playSound(Sound.ENTRY);
    }

    public void playSound(Sound s) {
        // BLOOD SPACE uses the host application's soundtrack; upstream audio assets are not redistributed.
    }
    BitmapFactory.Options sboptions = new BitmapFactory.Options();
    /**
     * load and scale bitmap according to the apps scale factors.
     *
     */
    public Bitmap getScaledBitmap(String fname) throws IOException
    {
        InputStream inputStream = getAssets().open("blastar/" + fname);
        Bitmap btm = BitmapFactory.decodeStream(inputStream);
        if (btm == null) throw new IOException("Invalid BLOOD SPACE asset: " + fname);
        inputStream.close();
        return btm;
    }


    DisplayMetrics getDisplayMetrics() { return dm; }

    /**
     * Handle resuming of the game,
     */
    @Override
    protected void onResume() {
        super.onResume();
        if (mainView != null) mainView.resume();
    }

    /*
     * Back pressed
     */
    @Override
    public void onBackPressed() {
        if(currentScreen != entryScreen) {
            if(currentScreen == playScreen){

                levelScreen.resetVariables();
                playSound(Sound.LEVEL_SELECTION);
                currentScreen = levelScreen;

            }else if(currentScreen == levelScreen){
                playSound(Sound.ENTRY);
                currentScreen = entryScreen;
                levelScreen.resetVariables();
            }else if(currentScreen == aboutScreen){
                currentScreen = entryScreen;
            }

        }else{
            finishWithGameResult();
        }


    }

    /**
     * Handle pausing of the game.
     */
    @Override
    protected void onPause() {
        super.onPause();
        if (mainView != null) mainView.pause();
    }

    @Override protected void onDestroy() {
        if (mainView != null) mainView.pause();
        super.onDestroy();
    }



    public Typeface getGameFont() {
        return gamefont;
    }
    public Typeface getLevelFont() {
        return levelfont;
    }


    /**
     * Start a new game.
     */
    public void startGame(int level) {
        this.playScreen.initGame(level);
        currentScreen = this.playScreen;
    }

    public void startLevelScreen(){
        currentScreen = this.levelScreen;
    }

    /**
     * Leave game and return to title screen.
     */
    public void leaveGame() {
        currentScreen = this.entryScreen;
    }

    /**
     * completely exit the game.
     */
    public void exit() { finishWithGameResult(); }

    private void finishWithGameResult() {
        Intent result = new Intent();
        result.putExtra("completed", gameCompleted);
        result.putExtra("level", completedLevel);
        result.putExtra("score", completedScore);
        result.putExtra("enemies", completedEnemies);
        result.putExtra("stars", completedStars);
        result.putExtra("session_id", getIntent().getStringExtra("bc_arcade_session_id"));
        setResult(RESULT_OK, result);
        finish();
    }

    public void onLevelCompleted(int level, int score, int enemies, int stars) {
        gameCompleted = true;
        completedLevel = Math.max(completedLevel, level);
        completedScore = Math.max(completedScore, score);
        completedEnemies = Math.max(completedEnemies, enemies);
        completedStars = Math.max(completedStars, stars);
    }

    /**
     * This inner class handles the main render loop, and delegates drawing and event handling to
     * the individual screens.
     */
    private class FullScreenView extends SurfaceView implements Runnable, View.OnTouchListener {
        private volatile boolean isRendering = false;
        Thread renderThread = null;
        SurfaceHolder holder;

        public FullScreenView(Context context) {
            super(context);
            holder = getHolder();
            currentScreen = entryScreen;
            setOnTouchListener(this);
        }

        public void resume() {
            if (isRendering) return;
            isRendering = true;
            renderThread = new Thread(this, "BLOOD-SPACE-RENDER");
            renderThread.start();
        }

        @Override
        public void run() {
            while (isRendering) {
                if (!holder.getSurface().isValid()) {
                    try { Thread.sleep(10); } catch (InterruptedException e) { Thread.currentThread().interrupt(); break; }
                    continue;
                }
                Canvas canvas = null;
                try {
                    Screen screen = currentScreen;
                    if (screen != null) {
                        screen.update(this);
                        canvas = holder.lockCanvas();
                        if (canvas != null) screen.draw(canvas, this);
                    }
                } catch (Exception e) {
                    Log.e(LOG_ID, "Render loop recovered from a frame error", e);
                } finally {
                    if (canvas != null) {
                        try { holder.unlockCanvasAndPost(canvas); } catch (Exception ignored) { }
                    }
                }
                try { Thread.sleep(16); } catch (InterruptedException e) { Thread.currentThread().interrupt(); break; }
            }
        }

        public void pause() {
            isRendering = false;
            Thread thread = renderThread;
            if (thread == null || thread == Thread.currentThread()) return;
            try { thread.join(1200); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            renderThread = null;
        }

        public boolean onTouch(View v, MotionEvent event) {
            try {

                return currentScreen.onTouch(event);
            }
            catch (Exception e) {
                Log.d(LOG_ID, "onTouch", e);
            }
            return false;
        }
    }
}
