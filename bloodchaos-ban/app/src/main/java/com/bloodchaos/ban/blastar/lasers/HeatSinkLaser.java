package com.bloodchaos.ban.blastar.lasers;

import android.graphics.Bitmap;

import com.bloodchaos.ban.blastar.spaceships.Ship;
import com.bloodchaos.ban.blastar.spaceships.ShipType;
import com.bloodchaos.ban.blastar.utils.HeatSinker;

/**
 * Created by Dylan on 7/19/2017.
 */

public class HeatSinkLaser extends ShipLaser {
    HeatSinker hs;
    Bitmap bmp;
    private float x;
    private float y;
    private float dx;
    private float dy;

    public HeatSinkLaser(Ship ship, Bitmap bmp, int x , int y){
        setEnemyLaser(true);
        setShip(ship);
        this.bmp = bmp;
        this.x = x;
        this.y = y;
        hs = new HeatSinker();

    }

    public void updateHeatsink(float x, float y, float cpx, float cpy){
        hs.updateHeatsink(x,y,cpx,cpy);
        this.dy = hs.getDy();
        this.dx = hs.getDx();
    }

}
