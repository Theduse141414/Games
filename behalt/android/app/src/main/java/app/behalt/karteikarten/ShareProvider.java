package app.behalt.karteikarten;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/** Gibt eine geteilte Stapel-Datei nur lesend an die gewählte App weiter. */
public class ShareProvider extends ContentProvider {
    /** Neue Datei im Zwischenspeicher; ältere geteilte Dateien werden dabei aufgeräumt. */
    static File file(Context c, String name) {
        File dir = dir(c);
        dir.mkdirs();
        File[] old = dir.listFiles();
        long limit = System.currentTimeMillis() - 86400000L;
        if (old != null) for (File f : old) if (f.lastModified() < limit) f.delete();
        return new File(dir, new File(name).getName());
    }

    static Uri uri(Context c, File f) {
        return new Uri.Builder().scheme("content").authority(c.getPackageName() + ".teilen").appendPath(f.getName()).build();
    }

    private static File dir(Context c) { return new File(c.getCacheDir(), "teilen"); }

    private File resolve(Uri u) throws FileNotFoundException {
        String n = u.getLastPathSegment();
        File f = new File(dir(getContext()), new File(n == null ? "" : n).getName());   // getName: kein ../
        if (!f.isFile()) throw new FileNotFoundException(u.toString());
        return f;
    }

    @Override public boolean onCreate() { return true; }

    @Override
    public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException("nur lesen");
        return ParcelFileDescriptor.open(resolve(u), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri u, String[] cols, String sel, String[] args, String sort) {
        String[] c = cols == null ? new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE } : cols;
        MatrixCursor out = new MatrixCursor(c, 1);
        try {
            File f = resolve(u);
            Object[] row = new Object[c.length];
            for (int i = 0; i < c.length; i++) row[i] = OpenableColumns.DISPLAY_NAME.equals(c[i]) ? f.getName() : OpenableColumns.SIZE.equals(c[i]) ? f.length() : null;
            out.addRow(row);
        } catch (FileNotFoundException e) { /* leere Antwort */ }
        return out;
    }

    @Override public String getType(Uri u) { return "application/json"; }
    @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri u, String s, String[] a) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { throw new UnsupportedOperationException(); }
}
