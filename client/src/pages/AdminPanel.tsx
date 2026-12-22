import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { Redirect, useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { Plus, Edit, Trash2, Users, FileText, ImageOff, LogOut } from 'lucide-react';
import { formatArticleDate } from '@/lib/articleDates';
import { getArticles, createArticle, updateArticle, deleteArticle, Article } from '@/lib/articles';
import ArticleImageUpload from '@/components/admin/ArticleImageUpload';
import EditorialEditor from '@/components/admin/EditorialEditor';
import { EDITORIAL_PANEL_ENABLED } from '@/lib/editorialFeatureFlag';

interface Profile {
  id: string;
  username: string;
  role: string;
  created_at: string;
}

const AdminPanel = () => {
  const { user, loading, signOut } = useAuth();
  const [location] = useLocation();
  const { toast } = useToast();
  const adminQuery = new URLSearchParams(location.split('?')[1] ?? '');
  const requestedTab = adminQuery.get('tab') === 'editorial' ? 'editorial' : 'articles';
  const requestedStep = Number(adminQuery.get('step'));
  const initialEditorialStep = requestedStep >= 1 && requestedStep <= 4 ? requestedStep as 1 | 2 | 3 | 4 : 1;
  const [activeTab, setActiveTab] = useState(requestedTab);
  const [articles, setArticles] = useState<Article[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(false);

  const [newArticle, setNewArticle] = useState({
    title: '',
    description: '',
    category: 'Direito Civil',
    button_text: 'Saiba mais',
    url: '',
    image_url: ''
  });

  const categories = [
    'Direito Civil',
    'Direito Bancário', 
    'Direito do Trabalho',
    'Direito de Família',
    'Direito do Consumidor',
    'Direito Empresarial'
  ];

  // Load articles and profiles only for confirmed administrators
  useEffect(() => {
    setActiveTab(requestedTab);
  }, [requestedTab]);

  useEffect(() => {
    if (!loading && user && user.role === 'admin') {
      loadArticles();
      loadProfiles();
    }
  }, [user, loading]);

  const loadArticles = async () => {
    setIsLoadingData(true);
    try {
      const articlesList = await getArticles();
      setArticles(articlesList);
    } catch (error) {
      toast({
        title: "Erro",
        description: "Erro ao carregar artigos",
        variant: "destructive"
      });
    } finally {
      setIsLoadingData(false);
    }
  };

  const loadProfiles = async () => {
    // For now, we'll skip loading profiles since we're using Firebase Auth
    // This can be implemented later if needed
    setProfiles([]);
  };



  const handleCreateArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!user) return;
    
    try {
      await createArticle({
        user_id: user.id,
        title: newArticle.title,
        description: newArticle.description,
        category: newArticle.category,
        button_text: newArticle.button_text,
        url: newArticle.url,
        image_url: newArticle.image_url,
        date: new Date().toISOString().split('T')[0]
      });

      toast({
        title: "Sucesso",
        description: "Artigo criado com sucesso!"
      });
      
      setNewArticle({
        title: '',
        description: '',
        category: 'Direito Civil',
        button_text: 'Saiba mais',
        url: '',
        image_url: ''
      });
      
      loadArticles();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message || "Erro ao criar artigo",
        variant: "destructive"
      });
    }
  };

  const handleUpdateArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingArticle || !user) return;

    try {
      await updateArticle(editingArticle.id, {
        user_id: user.id,
        title: editingArticle.title,
        description: editingArticle.description,
        category: editingArticle.category,
        button_text: editingArticle.button_text,
        url: editingArticle.url,
        image_url: editingArticle.image_url,
        date: editingArticle.date
      });

      toast({
        title: "Sucesso",
        description: "Artigo atualizado com sucesso!"
      });
      setEditingArticle(null);
      loadArticles();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message || "Erro ao atualizar artigo",
        variant: "destructive"
      });
    }
  };

  const handleDeleteArticle = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este artigo?')) return;

    try {
      await deleteArticle(id);

      toast({
        title: "Sucesso",
        description: "Artigo excluído com sucesso!"
      });
      loadArticles();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message || "Erro ao excluir artigo",
        variant: "destructive"
      });
    }
  };

  // Categorias harmonizadas com a identidade institucional (sem cores saturadas).
  const categoryColors: Record<string, string> = {
    'Direito Civil': 'border-border-strong bg-primary/10 text-primary',
    'Direito Bancário': 'border-border-strong bg-primary/10 text-primary',
    'Direito do Trabalho': 'border-border-strong bg-primary/10 text-primary',
    'Direito de Família': 'border-border-strong bg-primary/10 text-primary',
    'Direito do Consumidor': 'border-border-strong bg-primary/10 text-primary',
    'Direito Empresarial': 'border-border-strong bg-primary/10 text-primary'
  };

  // Fail-closed authorization: deny access unless confirmed administrator
  if (!loading && (!user || user.role !== 'admin')) {
    return <Redirect to="/auth" />;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-border border-t-primary" />
          <p className="text-sm text-muted-foreground">Verificando autorização administrativa...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Cabeçalho institucional */}
      <header className="border-b border-border bg-card">
        <div className="container">
          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div className="flex items-center gap-4">
              <img
                src="/lodi-logo-transparent.png"
                alt="Lodi Advocacia"
                width={330}
                height={403}
                className="h-11 w-auto"
              />
              <div>
                <h1 className="font-display text-xl font-semibold text-foreground lg:text-2xl">
                  Painel administrativo
                </h1>
                <p className="text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  Lodi Advocacia · OAB/SP 210.428
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden max-w-[16rem] truncate text-xs text-muted-foreground sm:block" title={user?.email}>
                {user?.email}
              </span>
              <Button variant="outline" size="sm" onClick={() => {
                if (import.meta.env.DEV && EDITORIAL_PANEL_ENABLED) {
                  void fetch('/api/editorial-ai/session', { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
                }
                void signOut();
              }}>
                <LogOut className="h-4 w-4" />
                Sair
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="container py-8 lg:py-10">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className={`grid w-full ${EDITORIAL_PANEL_ENABLED ? 'max-w-2xl grid-cols-3' : 'max-w-md grid-cols-2'}`}>
            <TabsTrigger value="articles" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] sm:text-[0.6875rem]">
              <FileText className="h-4 w-4" />
              <span>Artigos</span>
            </TabsTrigger>
            <TabsTrigger value="users" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] sm:text-[0.6875rem]">
              <Users className="h-4 w-4" />
              <span>Usuários</span>
            </TabsTrigger>
            {EDITORIAL_PANEL_ENABLED && (
              <TabsTrigger value="editorial" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] sm:text-[0.6875rem]">
                <FileText className="h-4 w-4" />
                <span>Editor editorial</span>
              </TabsTrigger>
            )}
          </TabsList>

          {/* Articles Management */}
          <TabsContent value="articles" className="space-y-6">
            {/* Create Article Form */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Plus className="h-5 w-5 text-primary" />
                  <span>Criar novo artigo</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateArticle} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="title">Título</Label>
                      <Input
                        id="title"
                        value={newArticle.title}
                        onChange={(e) => setNewArticle({...newArticle, title: e.target.value})}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="category">Categoria</Label>
                      <select
                        id="category"
                        value={newArticle.category}
                        onChange={(e) => setNewArticle({...newArticle, category: e.target.value})}
                        className="w-full px-3 py-2 border border-border rounded-md bg-background"
                        required
                      >
                        {categories.map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="description">Descrição</Label>
                    <Textarea
                      id="description"
                      value={newArticle.description}
                      onChange={(e) => setNewArticle({...newArticle, description: e.target.value})}
                      rows={3}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="button_text">Texto do Botão</Label>
                      <Input
                        id="button_text"
                        value={newArticle.button_text}
                        onChange={(e) => setNewArticle({...newArticle, button_text: e.target.value})}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="url">URL (opcional)</Label>
                      <Input
                        id="url"
                        type="url"
                        value={newArticle.url}
                        onChange={(e) => setNewArticle({...newArticle, url: e.target.value})}
                        placeholder="https://..."
                      />
                    </div>
                  </div>
                  
                  <ArticleImageUpload
                    value={newArticle.image_url}
                    onChange={(image_url) => setNewArticle({ ...newArticle, image_url })}
                  />
                  <Button type="submit" className="w-full md:w-auto">
                    Criar Artigo
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Articles List */}
            <Card>
              <CardHeader>
                <CardTitle>Artigos publicados</CardTitle>
              </CardHeader>
              <CardContent>
                {isLoadingData ? (
                  <div className="text-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-2"></div>
                    <p>Carregando artigos...</p>
                  </div>
                ) : articles.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    Nenhum artigo encontrado. Crie o primeiro artigo!
                  </p>
                ) : (
                  <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                    {articles.map((article) => (
                      <div key={article.id} className="p-4 transition-colors duration-200 ease-institutional hover:bg-secondary/40">
                        {editingArticle?.id === article.id ? (
                          <form onSubmit={handleUpdateArticle} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="space-y-2">
                                <Label>Título</Label>
                                <Input
                                  value={editingArticle.title}
                                  onChange={(e) => setEditingArticle({...editingArticle, title: e.target.value})}
                                  required
                                />
                              </div>
                              <div className="space-y-2">
                                <Label>Categoria</Label>
                                <select
                                  value={editingArticle.category}
                                  onChange={(e) => setEditingArticle({...editingArticle, category: e.target.value})}
                                  className="w-full px-3 py-2 border border-border rounded-md bg-background"
                                  required
                                >
                                  {categories.map(cat => (
                                    <option key={cat} value={cat}>{cat}</option>
                                  ))}
                                </select>
                              </div>
                            </div>
                            <div className="space-y-2">
                              <Label>Descrição</Label>
                              <Textarea
                                value={editingArticle.description}
                                onChange={(e) => setEditingArticle({...editingArticle, description: e.target.value})}
                                rows={3}
                                required
                              />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="space-y-2">
                                <Label>Texto do Botão</Label>
                                <Input
                                  value={editingArticle.button_text || ''}
                                  onChange={(e) => setEditingArticle({...editingArticle, button_text: e.target.value})}
                                  required
                                />
                              </div>
                              <div className="space-y-2">
                                <Label>URL (opcional)</Label>
                                <Input
                                  type="url"
                                  value={editingArticle.url || ''}
                                  onChange={(e) => setEditingArticle({...editingArticle, url: e.target.value})}
                                  placeholder="https://..."
                                />
                              </div>
                            </div>
                            <ArticleImageUpload
                              value={editingArticle.image_url || ''}
                              onChange={(image_url) => setEditingArticle({ ...editingArticle, image_url })}
                            />
                            <div className="flex space-x-2">
                              <Button type="submit" size="sm">Salvar</Button>
                              <Button type="button" variant="outline" size="sm" onClick={() => setEditingArticle(null)}>
                                Cancelar
                              </Button>
                            </div>
                          </form>
                        ) : (
                          <div className="flex gap-4">
                            {/* Miniatura única — sem duplicidade de imagens no card */}
                            <div className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-border bg-muted">
                              {article.image_url ? (
                                <img
                                  src={article.image_url}
                                  alt={article.title}
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                  onError={(event) => {
                                    event.currentTarget.style.display = 'none';
                                    const fallback = event.currentTarget.nextElementSibling as HTMLElement;
                                    if (fallback) fallback.style.display = 'flex';
                                  }}
                                />
                              ) : null}
                              <span
                                className="h-full w-full items-center justify-center text-muted-foreground"
                                style={{ display: article.image_url ? 'none' : 'flex' }}
                              >
                                <ImageOff className="h-4 w-4" />
                              </span>
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <h3 className="truncate font-medium text-foreground">{article.title}</h3>
                                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                                    <Badge
                                      variant="outline"
                                      className={`px-2 py-0.5 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] ${categoryColors[article.category] || 'border-border-strong bg-primary/10 text-primary'}`}
                                    >
                                      {article.category}
                                    </Badge>
                                    <span className="text-xs text-muted-foreground">
                                      {formatArticleDate(article)}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex shrink-0 items-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-9 w-9"
                                    title="Editar artigo"
                                    aria-label={`Editar artigo ${article.title}`}
                                    onClick={() => setEditingArticle(article)}
                                  >
                                    <Edit className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-9 w-9 text-muted-foreground hover:text-destructive"
                                    title="Excluir artigo"
                                    aria-label={`Excluir artigo ${article.title}`}
                                    onClick={() => handleDeleteArticle(article.id)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </div>

                              <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                                {article.description}
                              </p>

                              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                <span>Botão: “{article.button_text}”</span>
                                {article.url && (
                                  <a
                                    href={article.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-primary hover:underline"
                                  >
                                    Ver URL
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {EDITORIAL_PANEL_ENABLED && (
            <TabsContent value="editorial" className="space-y-6">
              <EditorialEditor
                initialDraftId={adminQuery.get('draft') ?? undefined}
                initialStep={initialEditorialStep}
              />
            </TabsContent>
          )}

          {/* Users Management */}
          <TabsContent value="users" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Usuários cadastrados</CardTitle>
              </CardHeader>
              <CardContent>
                {profiles.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    Nenhum usuário encontrado.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {profiles.map((profile) => (
                      <div key={profile.id} className="border border-border rounded-lg p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="font-semibold">{profile.username}</h3>
                            <p className="text-sm text-muted-foreground">
                              Cadastrado em: {new Date(profile.created_at).toLocaleDateString('pt-BR')}
                            </p>
                          </div>
                          <Badge variant={profile.role === 'admin' ? 'default' : 'secondary'}>
                            {profile.role}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default AdminPanel;
